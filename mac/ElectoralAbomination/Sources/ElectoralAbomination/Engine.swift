import Foundation
import JavaScriptCore

/// Runs core.js (the web app's engine, bundled) in a JavaScriptCore context on its own serial queue.
/// No web view: JavaScriptCore is the system's script engine, and every window is drawn in SwiftUI.
final class Engine: @unchecked Sendable {
    let queue = DispatchQueue(label: "electoral-abomination.engine", qos: .userInitiated)
    private var context: JSContext!
    private var ea: JSValue!
    let dataURL: URL

    init() {
        dataURL = Engine.findResources()
        queue.sync { self.boot() }
    }

    /// The app bundle's Resources folder (or, when run with `swift run`, the folder named by EA_RESOURCES).
    static func findResources() -> URL {
        if let env = ProcessInfo.processInfo.environment["EA_RESOURCES"] { return URL(fileURLWithPath: env) }
        return Bundle.main.resourceURL ?? URL(fileURLWithPath: ".")
    }

    private func boot() {
        context = JSContext()
        context.name = "Electoral Abomination engine"
        context.exceptionHandler = { _, exc in
            NSLog("[engine] %@", exc?.toString() ?? "unknown error")
        }
        let data = dataURL.appendingPathComponent("data")
        let read: @convention(block) (String) -> Any = { path in
            // only files inside the data folder
            guard !path.contains("..") else { return NSNull() }
            let url = data.appendingPathComponent(path)
            if let s = try? String(contentsOf: url, encoding: .utf8) { return s }
            return NSNull()
        }
        let defaults = UserDefaults.standard
        let get: @convention(block) (String) -> Any = { key in defaults.string(forKey: "store." + key) ?? NSNull() }
        let set: @convention(block) (String, JSValue) -> Void = { key, value in
            if value.isNull || value.isUndefined { defaults.removeObject(forKey: "store." + key) } else { defaults.set(value.toString(), forKey: "store." + key) }
        }
        let log: @convention(block) (String) -> Void = { NSLog("[engine] %@", $0) }
        let native = JSValue(newObjectIn: context)!
        native.setObject(read, forKeyedSubscript: "read" as NSString)
        native.setObject(get, forKeyedSubscript: "get" as NSString)
        native.setObject(set, forKeyedSubscript: "set" as NSString)
        native.setObject(log, forKeyedSubscript: "log" as NSString)
        context.setObject(native, forKeyedSubscript: "__native" as NSString)
        let script = (try? String(contentsOf: dataURL.appendingPathComponent("core.js"), encoding: .utf8)) ?? ""
        context.evaluateScript(script, withSourceURL: URL(string: "core.js"))
        ea = context.objectForKeyedSubscript("EA")
    }

    /// Call EA.<name>(args…) on the engine queue's thread. Must be called on `queue`.
    @discardableResult
    func call(_ name: String, _ args: Any...) -> String {
        dispatchPrecondition(condition: .onQueue(queue))
        guard let fn = ea?.objectForKeyedSubscript(name), !fn.isUndefined else { return "null" }
        let v = fn.call(withArguments: args)
        if let v, v.isString { return v.toString() }
        if let v, v.isBoolean { return v.toBool() ? "true" : "false" }
        if let v, v.isNumber { return v.toString() }
        return "null"
    }

    func decode<T: Decodable>(_ type: T.Type, _ name: String, _ args: Any...) -> T? {
        dispatchPrecondition(condition: .onQueue(queue))
        guard let fn = ea?.objectForKeyedSubscript(name), let v = fn.call(withArguments: args), v.isString,
              let data = v.toString().data(using: .utf8) else { return nil }
        do { return try JSONDecoder().decode(T.self, from: data) } catch {
            NSLog("[engine] %@ decode failed: %@", name, String(describing: error))
            return nil
        }
    }

    static func json(_ obj: Any) -> String {
        guard let d = try? JSONSerialization.data(withJSONObject: obj, options: [.fragmentsAllowed]) else { return "null" }
        return String(decoding: d, as: UTF8.self)
    }
    static func json<T: Encodable>(encodable obj: T) -> String {
        guard let d = try? JSONEncoder().encode(obj) else { return "null" }
        return String(decoding: d, as: UTF8.self)
    }
}
