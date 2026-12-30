<div align="center">
  <img src="../icons/icon-128.png" alt="Immerse Logo" width="128" />

  # Immerse
  
  **Immersive Image Viewer for Instagram Web**

  <p>
    Large-screen viewing with highest resolution images and intuitive fullscreen controls on Instagram.
  </p>

  <p>
    <a href="https://chromewebstore.google.com/detail/egabomjambbajoabfadlkibeknbjbehb">
      <img src="https://img.shields.io/badge/Chrome_Web_Store-Add_to_Chrome-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Add to Chrome from the Chrome Web Store" height="36" />
    </a>
  </p>

  <p>
    <a href="https://chromewebstore.google.com/detail/egabomjambbajoabfadlkibeknbjbehb"><img src="https://img.shields.io/chrome-web-store/v/egabomjambbajoabfadlkibeknbjbehb?style=flat-square&label=version" alt="Chrome Web Store version" /></a>
    <a href="https://chromewebstore.google.com/detail/egabomjambbajoabfadlkibeknbjbehb"><img src="https://img.shields.io/chrome-web-store/users/egabomjambbajoabfadlkibeknbjbehb?style=flat-square" alt="Chrome Web Store users" /></a>
  </p>
</div>

## About The Project

Immerse is a lightweight browser extension that transforms your Instagram viewing experience. By loading the maximum quality source images and displaying them in a cinematic fullscreen overlay, Immerse lets you appreciate photography and visual art without the clutter and limited small sized image display of the standard web interface.

<div align="center">
  <img src="screenshot1.jpg" alt="Immerse Viewer in action" width="800" />
</div>

## Key Features

* **Maximum Fidelity**: Automatically fetches and renders the highest resolution image available from Instagram's servers, bypassing standard feed compression.
* **Cinematic Overlay**: Creates a distraction-free, large-screen environment that brings focus entirely to the images.
* **Post Context**: An auto-hiding strip shows who posted a feed post, when, and its caption, so you never lose track while browsing. It can be turned off in the extension settings.
* **Seamless Integration**: Operates fluidly within the existing Instagram web layout with ability to navigate in the feed as a regular desktop image viewer.

## Supported Content

Immerse is focused on still photography and multi-image posts:
* **Feed Navigation**: Its primary focus is the instagram feeds, where it allows you to continuously navigate between posts as well as browse between individual images inside carousels.
* **Profile Grids**: Works seamlessly on user profile grids for opening and viewing posts. *Note: Carousel slide navigation is currently not supported when opening posts directly from a profile grid.*
* **Reels**: Video content and Reels are automatically filtered out to maintain a pure photography-focused experience.

<div align="center">
  <img src="screenshot2.jpg" alt="Immerse Viewer high-res detail" width="800" />
</div>

## Keyboard Shortcuts

Navigate and control the viewer efficiently using these keyboard shortcuts:

| Key | Action |
| --- | --- |
| `Esc` | Exit fullscreen (if active), or close the viewer |
| `→` / `L` | Next Post |
| `←` / `J` | Previous Post |
| `↓` / `]` | Next Slide (Carousel) |
| `↑` / `[` | Previous Slide (Carousel) |
| `F` | Toggle Fullscreen |
| `V` | Open original post on Instagram |
| `+` / `=` | Zoom In |
| `-` / `_` | Zoom Out |
| `0` | Reset Zoom |

## Getting Started

### Installation

Install Immerse from the [Chrome Web Store](https://chromewebstore.google.com/detail/egabomjambbajoabfadlkibeknbjbehb). It works in Chrome and other Chromium-based browsers such as Brave and Edge, and updates automatically.

#### Manual installation

To run the latest code or try changes before they reach the store:

1. Download or clone this repository to your local machine.
2. Open Google Chrome(or any browser that supports chrome extensions) and navigate to your Extensions page (ex - for chrome: `chrome://extensions/`).
3. Toggle on **Developer mode** in the top right corner.
4. Click the **Load unpacked** button.
5. Select the root directory of the `Immerse` project.

## Contributing

Contributions are what make the open source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

Please refer to [Contributing Guidelines](/docs/CONTRIBUTING.md) for detailed information on how you can help improve Immerse.

## Privacy

Immerse is built with privacy in mind. All image processing and UI enhancements happen locally on your device. The extension does not track your activity, collect personal data, or communicate with external analytics servers. 
