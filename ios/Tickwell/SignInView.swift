import SwiftUI

struct SignInView: View {
    @Environment(AppStore.self) private var store

    var body: some View {
        VStack(spacing: 20) {
            Spacer()
            Image("Logo")
                .resizable().scaledToFit().frame(width: 96, height: 96)
                .accessibilityHidden(true)
            Text("Tickwell").font(.tw(.largeTitle, .semibold)).foregroundStyle(Palette.ink)
            Text("Sign in").font(.tw(.headline)).foregroundStyle(Palette.muted)

            Button {
                Task { await store.signIn() }
            } label: {
                Group {
                    if store.isWorking { ProgressView().tint(.white) } else { Text("Sign in with Touch ID or Face ID") }
                }
                .frame(maxWidth: .infinity, minHeight: 28)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .disabled(store.isWorking)

            if let message = store.errorMessage {
                Text(message).font(.tw(.footnote)).foregroundStyle(Palette.danger).multilineTextAlignment(.center)
            }
            Spacer()
        }
        .padding(.horizontal, 32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.background)
    }
}
