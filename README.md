# ERDCraft — Visual Database Designer

> Design, visualize, and share database schemas instantly. Free, no signup, no backend.

## 🚀 Live Demo
Deploy to Vercel or GitHub Pages and share the link!

---

## ✨ Features

| Feature | Description |
|--------|-------------|
| 🖱️ Drag & Drop | Move tables freely, edges follow automatically |
| ⟶ Connect Mode | Draw relationships between tables visually |
| 📥 Import SQL | Paste CREATE TABLE statements → instant diagram |
| 🔗 Share via URL | Entire schema encoded in URL, no backend needed |
| 💾 Export SQL | Generate CREATE TABLE statements from diagram |
| 🖼️ Export PNG | Download diagram as image |
| {} Export JSON | Save/load schema as JSON |
| ↩️ Undo/Redo | Full history with Ctrl+Z / Ctrl+Y |
| 🔍 Search | Ctrl+F to find any table or field |
| ✨ Highlight | Click table to highlight all its relations |
| 📝 Sticky Notes | Add draggable notes on the canvas |
| 🗺️ Minimap | Always-visible navigation minimap |
| 💾 Auto-save | Saves to localStorage automatically |

---

## 🛠️ Tech Stack

- **Pure HTML/CSS/JS** — zero dependencies, zero frameworks
- **LocalStorage** — auto-saves your work in the browser
- **URL encoding** — share schemas via compressed URL params
- **Canvas API** — minimap and PNG export
- **SVG** — smooth, scalable edge rendering

---

## 🚢 Deployment

### Option 1: Vercel (Recommended)
```bash
# Install Vercel CLI
npm i -g vercel

# Deploy from project folder
cd erd-project
vercel

## ⌨️ Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `S` | Select mode |
| `C` | Connect mode |
| `Space` | Toggle pan |
| `Ctrl+Z` | Undo |
| `Ctrl+Y` | Redo |
| `Ctrl+F` | Search |
| `Delete` | Delete selected edge |
| `Esc` | Cancel / deselect |

---

## 📁 Project Structure

```
erd-project/
├── index.html     ← Landing page (marketing)
├── editor.html    ← Full ERD editor
└── README.md      ← This file
```

---

## 🔗 Sharing

Click the **Share** button in the editor toolbar. The entire schema is compressed and encoded into the URL — anyone with the link can open it instantly, no account needed.

---

Made with ♥ by **Upgrade Lab**
