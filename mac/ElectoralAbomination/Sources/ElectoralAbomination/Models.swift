import Foundation

// The engine's answers, as JSON from core.js (mac/core/core.ts). Field names match that file.

/// A face or party symbol to draw (core.ts, picture): `src` is a path under Resources or a data: URL.
struct Pic: Codable, Hashable { var src: String; var face: Bool; var color: String; var text: String; var party: String; var role: String }

struct PartyResult: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var short: String
    var color: String
    var colorDark: String?
    var seats: Int
    var change: Int
    var vote: Double
    /// votes counted (absent when the precincts aren't counted)
    var votes: Double?
    var voteChange: Double
    var onBallot: Bool
    var major: Bool
    var pic: Pic?
}

struct EntityResult: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var seats: [Int]
    var total: Int
    var shares: [Double]
    var plurality: Int
    var tied: [Int]
    var districts: Int
    var drawn: Bool
    var live: String?
    var liveIn: Double?
    var listSeats: [Int]?
    var overhang: Int
}

struct CloseRace: Codable, Identifiable, Hashable {
    var place: String
    var name: String
    var label: String
    var district: Int?
    var winner: Int
    var second: Int
    var margin: Double
    /// the winning margin in votes, where they're counted
    var votes: Double?
    var id: String { "\(place)#\(district ?? -1)" }
}

struct Results: Codable {
    var headline: String
    var sub: String
    var chamber: String
    var chamberId: String
    var totalSeats: Int
    var majority: Int
    var pending: Int
    var parties: [PartyResult]
    var order: [Int]
    var coalition: [Int]?
    var entities: [EntityResult]
    var closest: [CloseRace]
    var winner: Pic? = nil

    static let empty = Results(headline: "", sub: "", chamber: "", chamberId: "house", totalSeats: 0, majority: 0, pending: 0, parties: [], order: [], coalition: nil, entities: [], closest: [])
}

struct Option: Codable, Hashable, Identifiable {
    var value: String
    var label: String
    var desc: String?
    var id: String { value }
}

/// One control in the settings sidebar. The engine describes it; SettingsSidebar draws it natively.
struct Control: Codable, Hashable {
    var kind: String
    var action: String?
    var label: String?
    var desc: String?
    var text: String?
    var options: [Option]?
    var min: Double?
    var max: Double?
    var step: Double?
    var display: String?
    var stringValue: String?
    var boolValue: Bool?
    var numberValue: Double?

    enum CodingKeys: String, CodingKey { case kind, action, label, desc, text, options, min, max, step, display, value }

    init(from d: Decoder) throws {
        let c = try d.container(keyedBy: CodingKeys.self)
        kind = try c.decode(String.self, forKey: .kind)
        action = try c.decodeIfPresent(String.self, forKey: .action)
        label = try c.decodeIfPresent(String.self, forKey: .label)
        desc = try c.decodeIfPresent(String.self, forKey: .desc)
        text = try c.decodeIfPresent(String.self, forKey: .text)
        options = try c.decodeIfPresent([Option].self, forKey: .options)
        min = try c.decodeIfPresent(Double.self, forKey: .min)
        max = try c.decodeIfPresent(Double.self, forKey: .max)
        step = try c.decodeIfPresent(Double.self, forKey: .step)
        display = try c.decodeIfPresent(String.self, forKey: .display)
        if let b = try? c.decode(Bool.self, forKey: .value) { boolValue = b }
        else if let n = try? c.decode(Double.self, forKey: .value) { numberValue = n }
        else if let s = try? c.decode(String.self, forKey: .value) { stringValue = s }
    }
    func encode(to e: Encoder) throws {
        var c = e.container(keyedBy: CodingKeys.self)
        try c.encode(kind, forKey: .kind)
    }
}

struct BallotSection: Codable, Identifiable, Hashable {
    var id: String
    var title: String
    var caption: String
    var note: String?
    var controls: [Control]
}

struct Vec3: Codable, Hashable {
    var x: Double, y: Double, z: Double
    init(_ x: Double, _ y: Double, _ z: Double) { self.x = x; self.y = y; self.z = z }
    init(from d: Decoder) throws {
        var c = try d.unkeyedContainer()
        x = try c.decode(Double.self); y = try c.decode(Double.self); z = try c.decode(Double.self)
    }
    func encode(to e: Encoder) throws {
        var c = e.unkeyedContainer()
        try c.encode(x); try c.encode(y); try c.encode(z)
    }
    subscript(i: Int) -> Double {
        get { i == 0 ? x : i == 1 ? y : z }
        set { if i == 0 { x = newValue } else if i == 1 { y = newValue } else { z = newValue } }
    }
}

struct PartyRow: Codable, Identifiable, Hashable {
    var id: String
    var name: String
    var short: String
    var color: String
    var colorDark: String?
    var pos: Vec3
    var custom: Bool
    var onBallot: Bool
    var major: Bool
    var swing: Double
    var seats: Int
    var vote: Double
}
struct Axis: Codable, Hashable { var name: String; var lo: String; var hi: String }
struct Template: Codable, Hashable, Identifiable { var id: String; var label: String }
struct PartiesModel: Codable {
    var templates: [Template]
    var template: String
    var advanced: Bool
    var colors: [String]
    var parties: [PartyRow]
    var axes: [Axis]
    static let empty = PartiesModel(templates: [], template: "us", advanced: false, colors: [], parties: [], axes: [])
}

struct Candidate: Codable, Hashable {
    var name: String
    var home: String?
    var div: Vec3
    var idiv: [String: Double]?
    var race: String?
    var age: String?
    var sex: String?
    /// 0–100 each: cha, aura, wealth, name, rep
    var traits: [String: Double]?
    /// age in years
    var years: Double?
}
struct Ticket: Codable, Hashable {
    var pres: Candidate
    var vp: Candidate
}
struct Place: Codable, Hashable, Identifiable { var id: String; var name: String }
struct IssueInfo: Codable, Hashable, Identifiable { var id: String; var name: String; var lo: String; var hi: String; var weight: Double?; var era: Double? }
struct TicketParty: Codable, Hashable, Identifiable { var id: String; var name: String; var color: String; var ticket: Ticket }
struct TraitInfo: Codable, Hashable, Identifiable { var id: String; var name: String; var desc: String }
struct AgeInfo: Codable, Hashable { var name: String; var desc: String; var min: Double; var max: Double }
struct TicketsModel: Codable {
    /// what the sheet says about home states and divergence
    var note: String? = nil
    var advanced: Bool
    var maxDiv: Double
    var maxIdiv: Double
    var places: [Place]
    var identity: [String: [Option]]
    var issues: [IssueInfo]
    var traits: [TraitInfo]? = nil
    var age: AgeInfo? = nil
    var preset: String? = nil
    var parties: [TicketParty]
    static let empty = TicketsModel(advanced: false, maxDiv: 0.5, maxIdiv: 1, places: [], identity: [:], issues: [], parties: [])
}

struct StanceParty: Codable, Hashable, Identifiable { var id: String; var name: String; var color: String; var stances: [Double]; var defaults: [Double]; var custom: Bool }
struct TurnRow: Codable, Hashable, Identifiable { var id: String; var name: String; var value: Double }
struct TurnDim: Codable, Hashable, Identifiable { var id: String; var name: String; var rows: [TurnRow] }
struct IssuesModel: Codable {
    var advanced: Bool
    var issues: [IssueInfo]
    var parties: [StanceParty]
    var base: [TurnRow]? = nil
    var groups: [TurnDim]? = nil
    static let empty = IssuesModel(advanced: false, issues: [], parties: [])
}

/// `name`: a real constituency's (Britain, Germany, Japan and South Korea on their own maps)
struct DistrictRow: Codable, Hashable, Identifiable { var n: Int; var name: String?; var winner: Int; var margin: Double; var shares: [Double]; var votes: [Double]?; var id: Int { n } }
/// A place drawn by its real constituencies: their names, winner and margin pairs, and each party's share in each.
struct SeatRun: Codable { var place: String; var names: [String]; var results: [Double]; var shares: [[Double]] }
struct PollRow: Codable, Hashable, Identifiable { var cat: String; var label: String; var weight: Double; var shares: [Double]; var id: String { cat } }
struct PollDim: Codable, Hashable, Identifiable { var id: String; var label: String; var rows: [PollRow] }
struct PlaceDetail: Codable {
    var id: String
    var name: String
    var pop: Int
    var seats: [Int]
    var total: Int
    var shares: [Double]
    /// votes counted per party (absent when the precincts aren't counted)
    var counted: [Double]?
    var change: [Double]?
    var plurality: Int
    var drawer: String?
    var drawerBasis: String?
    var listSeats: [Int]?
    var overhang: Int
    var districts: [DistrictRow]
    var exitPoll: [PollDim]
}

struct NightContest: Codable, Hashable, Identifiable {
    var place: String
    var name: String
    var status: String
    var r: Double
    var lead: Int
    var margin: Double
    /// votes counted so far
    var votes: Double?
    var close: Double
    var callAt: Double?
    var id: String { name }
}
struct NightInfo: Codable { var end: Double; var winAt: Double?; var winner: Int; var majority: Int }
struct NightFrame: Codable {
    var clock: String
    var t: Double
    var share: Double
    var won: Bool
    var results: Results
    /// the constituencies called so far, where the map has them
    var seats: [SeatRun]?
    var contests: [NightContest]
}

struct InfoboxRow: Codable, Hashable { var label: String; var cells: [String]; var bold: Bool?; var link: Bool? }
struct InfoboxCol: Codable, Hashable { var party: String; var color: String; var legend: String; var pic: Pic? }
struct InfoboxModel: Codable {
    var title: String
    var pres: Bool
    var prev: String
    var next: String
    var date: String
    var seatsLine: String
    var neededLine: String
    var turnout: String
    var cols: [InfoboxCol]
    var rows: [InfoboxRow]
    var winner: String
    var winnerParty: String
    var beforeName: String
    var beforeParty: String
    var wikitext: String
}

struct LangInfo: Codable, Hashable, Identifiable { var id: String; var name: String; var rtl: Bool }

/// The settings fields Swift reads directly (the rest stays inside the engine).
struct SettingsSnapshot: Codable {
    var chamber: String
    var houseSize: Int
    var system: String
    var expanded: Bool
    /// 3.6: the map's region (usa, uk, de, na, eu, cn, world, legacy, custom)
    var region: String?
    var advanced: Bool?
    var decade: String?
    var year: Int?
}
struct EngineState: Codable { var settings: SettingsSnapshot; var canUndo: Bool; var selected: String? }

// map geometry (Albers USA units, 975 × 610)
struct GeoCounty: Codable { var fips: String; var state: String; var name: String; var polys: [[[Double]]] }
struct GeoPlace: Codable { var id: String; var rings: [[Double]] }
struct GeoBox: Codable { var rect: [Double]; var label: String }
struct Move: Codable { var k: Double; var tx: Double; var ty: Double }
struct Geometry: Codable {
    var frame: [Double]
    var akMove: Move?
    var hiMove: Move?
    var stateLinesNoAK: [[Double]]
    var nationNoAK: [[Double]]
    var akLines: [[Double]]
    var hiLines: [[Double]]?
    var counties: [GeoCounty]
    var stateLines: [[Double]]
    var countyLines: [[Double]]
    var nation: [[Double]]
    var fipsToId: [String: String]
    var expanded: [GeoPlace]
    var boxes: [GeoBox]
}
struct BorderView: Codable { var key: String; var owners: [String?]; var lines: [[Double]]; var linesNoAK: [[Double]]; var pieces: [BorderPiece]?; var coast: [[Double]]?; var coastNoAK: [[Double]]? }
/// a county split between states: one state's part of it
struct BorderPiece: Codable { var ci: Int; var state: String; var polys: [[[Double]]] }
struct DistrictPiece: Codable { var d: Int; var polys: [[[Double]]] }
/// `lines`: the lines between the districts, as runs of points; `loose`: the pieces leave hairline gaps
struct PlaceDistricts: Codable { var place: String; var pieces: [DistrictPiece]; var lines: [[Double]]; var loose: Bool; var results: [[Double]] }

struct PrecinctShapes: Codable { var place: String; var polys: [[[[Double]]]] }
