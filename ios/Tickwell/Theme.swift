import SwiftUI

extension Color {
    /// A colour that switches with light and dark mode.
    static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

/// Tickwell's palette, taken from the web app's styles.css.
enum Palette {
    static let accent = Color.dynamic(light: 0x304269, dark: 0x91BED4)
    static let background = Color.dynamic(light: 0xFFFFFF, dark: 0x151C2E)
    static let card = Color.dynamic(light: 0xFFFFFF, dark: 0x1F2942)
    static let ink = Color.dynamic(light: 0x1F2A44, dark: 0xEEF4FB)
    /// Body text in notes: softer than the ink used for titles.
    static let note = Color.dynamic(light: 0x4A5262, dark: 0xC9D3E6)
    static let muted = Color.dynamic(light: 0x5D6B89, dark: 0xA3B1CD)
    static let line = Color.dynamic(light: 0xD9E8F5, dark: 0x304269)
    static let danger = Color.dynamic(light: 0xC0283C, dark: 0xFF8D9C)
    /// The brand orange. Only for links on hover, which a phone has none of, so nothing uses it yet.
    static let orange = Color(UIColor(hex: 0xF26101))

    /// Background wash for a list theme (the web app's plain, moss, clay, plum, tide, dusk).
    static func wash(theme: String) -> Color {
        switch theme {
        case "moss": return .dynamic(light: 0xDCE8D4, dark: 0x1E2B1F)
        case "clay": return .dynamic(light: 0xF0DCCF, dark: 0x30231D)
        case "plum": return .dynamic(light: 0xE6D8EC, dark: 0x2A1F31)
        case "tide": return .dynamic(light: 0xCFE6EE, dark: 0x16303A)
        case "dusk": return .dynamic(light: 0xD6D9EE, dark: 0x1D2140)
        default: return background
        }
    }

    static func tint(forSmartList id: String) -> Color {
        switch id {
        case "myday": return .dynamic(light: 0x3E7FA6, dark: 0x91BED4)
        case "important": return danger
        case "planned": return .dynamic(light: 0x2E7D6B, dark: 0x7CCBB6)
        case "completed": return .dynamic(light: 0x5D6B89, dark: 0xA3B1CD)
        default: return accent
        }
    }
}

extension Font {
    private static let sizes: [Font.TextStyle: CGFloat] = [
        .largeTitle: 34, .title: 28, .title2: 22, .title3: 20, .headline: 17, .body: 17,
        .callout: 16, .subheadline: 15, .footnote: 13, .caption: 12, .caption2: 11,
    ]

    /// Figtree, the web app's typeface (and close to the logo's), scaling with Dynamic Type.
    static func tw(_ style: Font.TextStyle, _ weight: Font.Weight = .regular) -> Font {
        .custom(faceName(weight), size: sizes[style] ?? 17, relativeTo: style)
    }

    /// The font file is variable; each weight is registered under its own name.
    static func faceName(_ weight: Font.Weight) -> String {
        switch weight {
        case .ultraLight, .thin, .light: return "Figtree-Light"
        case .medium: return "Figtree-Medium"
        case .semibold: return "Figtree-SemiBold"
        case .bold: return "Figtree-Bold"
        case .heavy: return "Figtree-ExtraBold"
        case .black: return "Figtree-Black"
        default: return "Figtree-Regular"
        }
    }
}

/// Gives UIKit-drawn text (navigation titles, bar buttons) the same typeface.
@MainActor
func applyTypography() {
    func face(_ size: CGFloat, _ name: String) -> UIFont { UIFont(name: name, size: size) ?? .systemFont(ofSize: size) }
    let bar = UINavigationBarAppearance()
    bar.configureWithTransparentBackground()
    bar.largeTitleTextAttributes = [.font: face(34, "Figtree-SemiBold"), .foregroundColor: UIColor(Palette.ink)]
    bar.titleTextAttributes = [.font: face(17, "Figtree-Medium"), .foregroundColor: UIColor(Palette.ink)]
    UINavigationBar.appearance().standardAppearance = bar
    UINavigationBar.appearance().scrollEdgeAppearance = bar
}
