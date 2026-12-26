import Foundation
import Testing
@testable import Tickwell

struct ModelsTests {
    @Test("Decodes the server's state payload")
    func decodesServerState() throws {
        let state = try JSONDecoder().decode(AppState.self, from: Data(Fixtures.stateJSON.utf8))
        let task = try #require(state.tasks.first)
        #expect(task.title == "Pay rent")
        #expect(task.repeatRule?.unit == "month")
        #expect(task.steps.first?.completed == true)
        #expect(task.position == 1.5)
        #expect(state.settings.views["L1"]?.sort == SortPref(key: "due", desc: true))
        #expect(state.groups.first?.name == "Work")
    }

    @Test("Survives an encode and decode round trip")
    func roundTrips() throws {
        let state = try JSONDecoder().decode(AppState.self, from: Data(Fixtures.stateJSON.utf8))
        let again = try JSONDecoder().decode(AppState.self, from: JSONEncoder().encode(state))
        #expect(again == state)
    }

    @Test("Base64url converts both ways", arguments: ["", "a", "ab", "abc", "hello world?>"])
    func base64URL(text: String) {
        let data = Data(text.utf8)
        let encoded = data.base64URLEncodedString()
        #expect(!encoded.contains("+") && !encoded.contains("/") && !encoded.contains("="))
        #expect(Data(base64URLEncoded: encoded) == data)
    }
}

struct StateCacheTests {
    @Test("Saves, loads and clears the cached state")
    func cacheLifecycle() throws {
        let directory = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: directory) }
        let cache = StateCache(directory: directory)
        let state = try JSONDecoder().decode(AppState.self, from: Data(Fixtures.stateJSON.utf8))

        #expect(cache.load() == nil)
        cache.save(state)
        #expect(cache.load() == state)
        cache.clear()
        #expect(cache.load() == nil)
    }
}
