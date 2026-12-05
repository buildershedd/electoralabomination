import Foundation

/// Scenario files (.elabs), byte for byte the web app's format (src/state/elabs.ts):
/// "ELABS", version, flags (bit 0: deflate-raw), then a 4-byte little-endian JSON length, the JSON,
/// and the pictures' bytes; the JSON lists each picture as [mime type, offset, length] into that tail.
enum Elabs {
    enum Failure: Error, Equatable { case notElabs, newer, broken }
    struct Scenario { var settings: [String: Any]; var pictures: [String: Data] }

    static let magic: [UInt8] = Array("ELABS".utf8)
    static let version: UInt8 = 1

    static func mime(of d: Data) -> String {
        let b = [UInt8](d.prefix(12))
        if b.starts(with: [0x89, 0x50, 0x4E, 0x47]) { return "image/png" }
        if b.starts(with: [0xFF, 0xD8]) { return "image/jpeg" }
        if b.starts(with: Array("GIF8".utf8)) { return "image/gif" }
        if b.count >= 12, b[8...11].elementsEqual(Array("WEBP".utf8)) { return "image/webp" }
        if let s = String(data: d.prefix(200), encoding: .utf8), s.contains("<svg") { return "image/svg+xml" }
        return "image/png"
    }

    static func encode(settings: [String: Any], pictures: [String: Data]) -> Data {
        var tail = Data()
        var pics: [String: Any] = [:]
        for (key, bytes) in pictures.sorted(by: { $0.key < $1.key }) {
            pics[key] = [mime(of: bytes), tail.count, bytes.count]
            tail.append(bytes)
        }
        var head: [String: Any] = ["app": "electoral-abomination", "v": Int(version), "saved": ISO8601DateFormatter().string(from: Date()), "s": settings]
        if !pics.isEmpty { head["p"] = pics }
        let json = (try? JSONSerialization.data(withJSONObject: head)) ?? Data("{}".utf8)
        var body = Data()
        var len = UInt32(json.count).littleEndian
        body.append(Data(bytes: &len, count: 4))
        body.append(json)
        body.append(tail)
        let packed = try? (body as NSData).compressed(using: .zlib) as Data
        var file = Data(magic)
        file.append(version)
        file.append(packed == nil ? 0 : 1)
        file.append(packed ?? body)
        return file
    }

    static func decode(_ file: Data) -> Result<Scenario, Failure> {
        let f = [UInt8](file)
        guard f.count >= 7, Array(f[0..<5]) == magic else { return .failure(.notElabs) }
        guard f[5] <= version else { return .failure(.newer) }
        var body = Data(f[7...])
        if f[6] & 1 == 1 {
            guard let d = try? (body as NSData).decompressed(using: .zlib) as Data else { return .failure(.broken) }
            body = d
        }
        let b = [UInt8](body)
        guard b.count >= 4 else { return .failure(.broken) }
        let len = Int(UInt32(b[0]) | UInt32(b[1]) << 8 | UInt32(b[2]) << 16 | UInt32(b[3]) << 24)
        guard 4 + len <= b.count, let head = try? JSONSerialization.jsonObject(with: Data(b[4..<(4 + len)])) as? [String: Any] else { return .failure(.broken) }
        guard head["app"] as? String == "electoral-abomination" else { return .failure(.notElabs) }
        let tail = Data(b[(4 + len)...])
        var pictures: [String: Data] = [:]
        for (key, v) in (head["p"] as? [String: Any]) ?? [:] {
            if let url = v as? String, url.hasPrefix("data:image/"), let comma = url.firstIndex(of: ",") {
                if let d = Data(base64Encoded: String(url[url.index(after: comma)...])) { pictures[key] = d }
                continue
            }
            guard let a = v as? [Any], a.count == 3, let off = a[1] as? Int, let n = a[2] as? Int, off >= 0, n >= 0, off + n <= tail.count else { continue }
            pictures[key] = tail.subdata(in: off..<(off + n))
        }
        return .success(Scenario(settings: head["s"] as? [String: Any] ?? [:], pictures: pictures))
    }
}
