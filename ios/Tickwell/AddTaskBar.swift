import SwiftUI

/// The "Add a Task" bar at the bottom of a list. Return adds the task and keeps the keyboard up for the next one.
struct AddTaskBar: View {
    @Environment(AppStore.self) private var store
    let viewID: String
    @State private var title = ""
    @FocusState private var focused: Bool

    var body: some View {
        HStack(spacing: 12) {
            Image(systemName: "plus").foregroundStyle(Palette.accent)
            TextField("Add a Task", text: $title)
                .focused($focused)
                .submitLabel(.done)
                .onSubmit {
                    store.addTask(title, viewID: viewID)
                    title = ""
                    focused = true
                }
        }
        .padding(.horizontal, 16)
        .frame(minHeight: 52)
        .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 8))
        .padding(.horizontal, 16)
        .padding(.vertical, 8)
    }
}
