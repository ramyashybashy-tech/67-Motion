import SwiftUI
import UIKit
import WebKit
import PhotosUI
import UniformTypeIdentifiers

@main
struct SoulMotionApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView().ignoresSafeArea(.all)
        }
    }
}

struct ContentView: UIViewRepresentable {
    func makeCoordinator() -> WebCoordinator { WebCoordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let coordinator = context.coordinator
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: "soulapp")
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.allowsAirPlayForMediaPlayback = true
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.preferences.javaScriptCanOpenWindowsAutomatically = false

        // Keep projects and appearance settings in native storage too, so they survive app restarts.
        let bridge = coordinator.storageBridge
        config.userContentController.add(bridge, name: "soulstore")
        let persistJS = """
        (function () {
          var snapshot = \(bridge.snapshotJSON);
          try {
            for (var k in snapshot) {
              if (window.localStorage.getItem(k) === null) window.localStorage.setItem(k, snapshot[k]);
            }
          } catch (e) {}
          function post(msg) {
            try { window.webkit.messageHandlers.soulstore.postMessage(msg); } catch (e) {}
          }
          try {
            var s = Storage.prototype.setItem, r = Storage.prototype.removeItem, c = Storage.prototype.clear;
            Storage.prototype.setItem = function (k, v) { s.call(this, k, String(v)); if (this === window.localStorage) post({ op: 'set', key: String(k), value: String(v) }); };
            Storage.prototype.removeItem = function (k) { r.call(this, k); if (this === window.localStorage) post({ op: 'remove', key: String(k) }); };
            Storage.prototype.clear = function () { c.call(this); if (this === window.localStorage) post({ op: 'clear' }); };
          } catch (e) {}
        })();
        """
        config.userContentController.addUserScript(WKUserScript(source: persistJS, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.uiDelegate = coordinator
        webView.navigationDelegate = coordinator
        webView.allowsBackForwardNavigationGestures = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.bounces = false
        webView.scrollView.backgroundColor = .black
        webView.backgroundColor = .black
        webView.isOpaque = false
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        coordinator.webView = webView
        webView.load(URLRequest(url: URL(string: "soulapp://app/index.html")!))
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

final class StorageBridge: NSObject, WKScriptMessageHandler {
    private let defaultsKey = "soulmotion.localStorage.v1"
    private var store: [String: String]

    override init() {
        store = (UserDefaults.standard.dictionary(forKey: defaultsKey) as? [String: String]) ?? [:]
        super.init()
    }

    var snapshotJSON: String {
        let data = (try? JSONSerialization.data(withJSONObject: store)) ?? Data("{}".utf8)
        return String(data: data, encoding: .utf8) ?? "{}"
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let op = body["op"] as? String else { return }
        if op == "set", let key = body["key"] as? String, let value = body["value"] as? String {
            store[key] = value
        } else if op == "remove", let key = body["key"] as? String {
            store.removeValue(forKey: key)
        } else if op == "clear" {
            store.removeAll()
        } else {
            return
        }
        UserDefaults.standard.set(store, forKey: defaultsKey)
    }
}

final class BundleSchemeHandler: NSObject, WKURLSchemeHandler {
    private let root: URL? = Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true)

    private static let mime: [String: String] = [
        "html": "text/html; charset=utf-8",
        "css": "text/css; charset=utf-8",
        "js": "text/javascript; charset=utf-8",
        "mjs": "text/javascript; charset=utf-8",
        "json": "application/json; charset=utf-8",
        "png": "image/png",
        "jpg": "image/jpeg",
        "jpeg": "image/jpeg",
        "gif": "image/gif",
        "webp": "image/webp",
        "svg": "image/svg+xml",
        "mp4": "video/mp4",
        "m4a": "audio/mp4",
        "mp3": "audio/mpeg",
        "wav": "audio/wav",
        "usdz": "model/vnd.usdz+zip",
        "ico": "image/x-icon",
        "ttf": "font/ttf",
        "otf": "font/otf",
        "webmanifest": "application/manifest+json; charset=utf-8",
        "txt": "text/plain; charset=utf-8"
    ]

    private func respond(_ task: WKURLSchemeTask, url: URL, status: Int, headers: [String: String], body: Data) {
        var all = headers
        all["Content-Length"] = "\(body.count)"
        all["Cache-Control"] = "no-store"
        all["Accept-Ranges"] = "bytes"
        guard let response = HTTPURLResponse(url: url, statusCode: status, httpVersion: "HTTP/1.1", headerFields: all) else {
            task.didFailWithError(NSError(domain: "SoulMotion", code: 500, userInfo: nil))
            return
        }
        task.didReceive(response)
        if body.count > 0 { task.didReceive(body) }
        task.didFinish()
    }

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let root = root else {
            task.didFailWithError(NSError(domain: "SoulMotion", code: 500, userInfo: [NSLocalizedDescriptionKey: "Bundle is missing"]))
            return
        }
        var rel = url.path
        if rel.isEmpty || rel == "/" { rel = "/index.html" }
        let decoded = (rel.removingPercentEncoding ?? rel).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let rootPath = root.standardizedFileURL.path
        let target = root.appendingPathComponent(decoded.isEmpty ? "index.html" : decoded).standardizedFileURL
        let isInside = target.path == rootPath || target.path.hasPrefix(rootPath + "/")

        guard isInside, FileManager.default.fileExists(atPath: target.path), !target.hasDirectoryPath else {
            // Single page app fallback: routes without a file extension open index.html.
            let ext = (decoded as NSString).pathExtension
            let fallback = root.appendingPathComponent("index.html")
            if ext.isEmpty, let data = try? Data(contentsOf: fallback) {
                respond(task, url: url, status: 200, headers: ["Content-Type": Self.mime["html"]!], body: data)
            } else {
                task.didFailWithError(NSError(domain: "SoulMotion", code: 404, userInfo: [NSLocalizedDescriptionKey: "Not found: \(decoded)"]))
            }
            return
        }

        guard let data = try? Data(contentsOf: target) else {
            task.didFailWithError(NSError(domain: "SoulMotion", code: 500, userInfo: [NSLocalizedDescriptionKey: "Cannot read file"]))
            return
        }
        let type = Self.mime[target.pathExtension.lowercased()] ?? "application/octet-stream"

        // Range requests, needed for video and audio seeking.
        if let range = task.request.value(forHTTPHeaderField: "Range"), range.hasPrefix("bytes=") {
            let spec = String(range.dropFirst(6)).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false)
            if spec.count == 2 {
                let start = Int(spec[0]) ?? 0
                let end = spec[1].isEmpty ? data.count - 1 : min(Int(spec[1]) ?? data.count - 1, data.count - 1)
                if start <= end && start < data.count {
                    let slice = data.subdata(in: start...end)
                    respond(task, url: url, status: 206, headers: [
                        "Content-Type": type,
                        "Content-Range": "bytes \(start)-\(end)/\(data.count)"
                    ], body: slice)
                    return
                }
                task.didFailWithError(NSError(domain: "SoulMotion", code: 416, userInfo: nil))
                return
            }
        }
        respond(task, url: url, status: 200, headers: ["Content-Type": type], body: data)
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

final class WebCoordinator: NSObject, WKNavigationDelegate, WKUIDelegate, PHPickerViewControllerDelegate, UIDocumentPickerDelegate {
    weak var webView: WKWebView?
    let storageBridge = StorageBridge()
    private var openPanelCompletion: (([URL]?) -> Void)?
    private var pickerStarted = Date()

    private func topController() -> UIViewController? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        let scene = scenes.first { $0.activationState == .foregroundActive } ?? scenes.first
        guard let window = scene?.windows.first(where: { $0.isKeyWindow }) ?? scene?.windows.first else { return nil }
        var top = window.rootViewController
        while let presented = top?.presentedViewController { top = presented }
        return top
    }

    // MARK: navigation

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = navigationAction.request.url else { decisionHandler(.allow); return }
        if let scheme = url.scheme?.lowercased(), ["soulapp", "about", "data", "blob"].contains(scheme) {
            decisionHandler(.allow)
            return
        }
        if navigationAction.navigationType == .linkActivated {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url { UIApplication.shared.open(url) }
        return nil
    }

    // MARK: alerts, confirm, prompt

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = UIAlertController(title: "67 Motion", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler() })
        if let vc = topController() { vc.present(alert, animated: true) } else { completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = UIAlertController(title: "67 Motion", message: message, preferredStyle: .alert)
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(false) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(true) })
        if let vc = topController() { vc.present(alert, animated: true) } else { completionHandler(false) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = UIAlertController(title: "67 Motion", message: prompt, preferredStyle: .alert)
        alert.addTextField { field in field.text = defaultText }
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in completionHandler(nil) })
        alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in completionHandler(alert.textFields?.first?.text ?? "") })
        if let vc = topController() { vc.present(alert, animated: true) } else { completionHandler(nil) }
    }

    // MARK: file input (photos, videos, audio, project files)

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        openPanelCompletion = completionHandler
        let sheet = UIAlertController(title: "Add media", message: nil, preferredStyle: .actionSheet)
        sheet.addAction(UIAlertAction(title: "Photo & Video Library", style: .default) { [weak self] _ in self?.presentPhotoPicker() })
        sheet.addAction(UIAlertAction(title: "Files", style: .default) { [weak self] _ in self?.presentDocumentPicker() })
        sheet.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in
            let done = self?.openPanelCompletion
            self?.openPanelCompletion = nil
            done?(nil)
        })
        if let vc = topController() { vc.present(sheet, animated: true) } else { finishOpenPanel(nil) }
    }

    private func finishOpenPanel(_ urls: [URL]?) {
        let done = openPanelCompletion
        openPanelCompletion = nil
        done?(urls)
    }

    private func presentPhotoPicker() {
        var config = PHPickerConfiguration(photoLibrary: .shared())
        config.filter = .any(of: [.images, .videos])
        config.selectionLimit = 0
        let picker = PHPickerViewController(configuration: config)
        picker.delegate = self
        topController()?.present(picker, animated: true)
    }

    private func presentDocumentPicker() {
        let picker = UIDocumentPickerViewController(forOpeningContentTypes: [.image, .movie, .audio, .data], asCopy: true)
        picker.allowsMultipleSelection = true
        picker.delegate = self
        topController()?.present(picker, animated: true)
    }

    func picker(_ picker: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        picker.dismiss(animated: true)
        if results.isEmpty { finishOpenPanel(nil); return }
        let group = DispatchGroup()
        let lock = NSLock()
        var urls: [URL] = []
        var order = 0
        for result in results {
            let provider = result.itemProvider
            let typeId: String
            if provider.hasItemConformingToTypeIdentifier(UTType.movie.identifier) {
                typeId = UTType.movie.identifier
            } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
                typeId = UTType.image.identifier
            } else {
                continue
            }
            order += 1
            let index = order
            group.enter()
            provider.loadFileRepresentation(forTypeIdentifier: typeId) { fileURL, _ in
                defer { group.leave() }
                guard let fileURL = fileURL else { return }
                let ext = fileURL.pathExtension.isEmpty ? (typeId == UTType.movie.identifier ? "mov" : "jpg") : fileURL.pathExtension
                let base = provider.suggestedName.isEmpty ? "media-\(index)" : provider.suggestedName
                let dest = FileManager.default.temporaryDirectory.appendingPathComponent("\(base)-\(index).\(ext)")
                try? FileManager.default.removeItem(at: dest)
                if (try? FileManager.default.copyItem(at: fileURL, to: dest)) != nil {
                    lock.lock(); urls.append(dest); lock.unlock()
                }
            }
        }
        group.notify(queue: .main) { [weak self] in
            let sorted = urls.sorted { $0.lastPathComponent < $1.lastPathComponent }
            self?.finishOpenPanel(sorted.isEmpty ? nil : sorted)
        }
    }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        finishOpenPanel(urls.isEmpty ? nil : urls)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        finishOpenPanel(nil)
    }
}
