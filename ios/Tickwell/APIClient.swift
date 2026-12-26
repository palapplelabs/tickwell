import Foundation

enum Server {
    /// Set in Config.xcconfig / Local.xcconfig and copied into Info.plist at build time.
    static let origin = "https://\(setting("TickwellHost"))"

    private static func setting(_ key: String) -> String {
        Bundle.main.object(forInfoDictionaryKey: key) as? String ?? ""
    }

    /// Simulator debug builds use a throwaway dev server on port 4195
    /// (DATA_DIR=<empty dir> AUTH_DISABLED=1 PORT=4195 node server/index.ts). Port 4178 is the
    /// default for the real local app, so it is deliberately not used here.
    /// Everything else, including device builds, uses production.
    static var baseURL: URL {
        #if DEBUG && targetEnvironment(simulator)
        return URL(string: "http://localhost:4195/")!
        #else
        return URL(string: "\(origin)/\(setting("TickwellPath"))")!
        #endif
    }
}

enum APIError: LocalizedError, Equatable {
    case unauthorized
    case server(status: Int, message: String)
    case offline

    var errorDescription: String? {
        switch self {
        case .unauthorized: return "Please sign in again."
        case .server(_, let message): return message
        case .offline: return "Can't reach Tickwell. Check your connection."
        }
    }
}

struct AuthStatus: Decodable {
    let authenticated: Bool
    let hasPasskeys: Bool
}

struct LoginChallenge {
    let ceremony: String
    let challenge: Data
    let rpID: String
}

/// Talks to the Tickwell server. The login is a cookie session kept by URLSession.
struct APIClient {
    private let session: URLSession

    init(session: URLSession = .shared) { self.session = session }

    private func makeRequest(_ path: String, method: String = "GET", body: Data? = nil) throws -> URLRequest {
        guard let url = URL(string: path, relativeTo: Server.baseURL) else { throw APIError.offline }
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.timeoutInterval = 20
        if let body {
            request.httpBody = body
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        }
        // The server only accepts writes that come from its own origin.
        if method != "GET" { request.setValue(Server.origin, forHTTPHeaderField: "Origin") }
        return request
    }

    private func send(_ request: URLRequest) async throws -> Data {
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: request)
        } catch {
            throw APIError.offline
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.offline }
        guard (200..<300).contains(http.statusCode) else {
            if http.statusCode == 401 { throw APIError.unauthorized }
            let message = (try? JSONDecoder().decode([String: String].self, from: data))?["error"]
            throw APIError.server(status: http.statusCode, message: message ?? "Request failed (\(http.statusCode))")
        }
        return data
    }

    private func get<T: Decodable>(_ path: String, as type: T.Type) async throws -> T {
        let data = try await send(try makeRequest(path))
        return try JSONDecoder().decode(T.self, from: data)
    }

    func authStatus() async throws -> AuthStatus { try await get("api/auth/status", as: AuthStatus.self) }

    func state() async throws -> AppState { try await get("api/state", as: AppState.self) }

    func loginChallenge() async throws -> LoginChallenge {
        struct Reply: Decodable {
            struct Options: Decodable { let challenge: String; let rpId: String? }
            let ceremony: String
            let options: Options
        }
        let data = try await send(try makeRequest("api/auth/login/options", method: "POST", body: Data("{}".utf8)))
        let reply = try JSONDecoder().decode(Reply.self, from: data)
        guard let challenge = Data(base64URLEncoded: reply.options.challenge) else { throw APIError.server(status: 0, message: "Bad sign-in challenge") }
        return LoginChallenge(ceremony: reply.ceremony, challenge: challenge, rpID: reply.options.rpId ?? Server.baseURL.host ?? "")
    }

    func loginVerify(ceremony: String, credential: PasskeyAssertion) async throws {
        let id = credential.credentialID.base64URLEncodedString()
        let body: [String: Any] = [
            "ceremony": ceremony,
            "response": [
                "id": id,
                "rawId": id,
                "type": "public-key",
                "authenticatorAttachment": "platform",
                "clientExtensionResults": [String: String](),
                "response": [
                    "clientDataJSON": credential.clientDataJSON.base64URLEncodedString(),
                    "authenticatorData": credential.authenticatorData.base64URLEncodedString(),
                    "signature": credential.signature.base64URLEncodedString(),
                    "userHandle": credential.userHandle.base64URLEncodedString(),
                ],
            ],
        ]
        _ = try await send(try makeRequest("api/auth/login/verify", method: "POST", body: JSONSerialization.data(withJSONObject: body)))
    }

    func putSettings(_ settings: Settings) async throws {
        _ = try await send(try makeRequest("api/settings", method: "PUT", body: JSONEncoder().encode(settings)))
    }

    func postChanges(_ changes: [Change]) async throws {
        _ = try await send(try makeRequest("api/changes", method: "POST", body: JSONEncoder().encode(changes)))
    }

    func deleteFile(id: String) async throws {
        _ = try await send(try makeRequest("api/files/\(id)", method: "DELETE"))
    }

    func logout() async {
        if let request = try? makeRequest("api/auth/logout", method: "POST", body: Data("{}".utf8)) { _ = try? await send(request) }
    }
}

extension Data {
    init?(base64URLEncoded text: String) {
        var value = text.replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        value += String(repeating: "=", count: (4 - value.count % 4) % 4)
        self.init(base64Encoded: value)
    }

    func base64URLEncodedString() -> String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").replacingOccurrences(of: "=", with: "")
    }
}
