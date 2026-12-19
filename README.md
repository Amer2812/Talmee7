# تلميح (Talmee7) — لعبة التلميحات العائلية

**تلميح** is an installable Android Progressive Web App (PWA) Arabic family hints guessing game — built to feel like a native mobile app, work **100% offline**, and shine in both daytime and evening family gatherings.

## Play & Install on Android

Once GitHub Pages is enabled, open the live HTTPS link on your Android phone in **Google Chrome** (or Samsung Internet):

- **Live App:** https://amer2812.github.io/Talmee7/

To install it as an Android app:
1. Open the link in **Google Chrome** on Android.
2. Tap the **"تثبيت" (Install)** button in the app bar or Chrome's **"Install App"** prompt.
3. Launch **تلميح** from your Android home screen in full-screen standalone mode — even with no internet connection!

## Highlights

- **Android-First Installable PWA**: Real `manifest.webmanifest`, adaptive maskable PNG app icons (`192x192` & `512x512`), offline-first Service Worker (`sw.js`), home-screen quick shortcuts, and zero external CSS runtime dependencies.
- **Tactile Arabian-Inspired UI**: Warm ceramic parchment Light Theme & **Night Majlis (مجلس الليل)** Dark Theme with matching Android status-bar `theme-color`, smooth bottom sheets, and micro-animations.
- **360 Curated Arabic Questions**: 6 categories (دول ومعالم، الأنبياء والرسل، الصحابة، حيوانات، اختراعات وعلوم، أكلات ومشروبات) × **60 questions each** split evenly across 3 levels (20 Easy, 20 Medium, 20 Hard), plus full support for adding & managing your own custom questions offline.
- **Multiple Play Modes**:
  - **تحدي سريع (Quick Challenge)**: Instant 6-question shuffled mix across all categories.
  - **رحلة المستويات (Solo Levels)**: Unlock levels as you earn points (`4 → 3 → 2 → 1` hint scoring), automatically prioritizing unsolved questions first.
  - **التحدي العائلي (Family Challenge)**: Up to 6 teams with pass-the-phone handoff cards, live turn tracker, and a Winner Celebration Podium.
- **Sensory Polish**: Synthesized Web Audio sound effects, Android tactile haptic feedback (`navigator.vibrate`), win streak tracker, floating `+4` score popups, confetti bursts, and an optional 30-second countdown ring timer.

## Project Structure

- `index.html` — Semantic RTL mobile PWA shell and bottom-sheet modals
- `styles.css` — Offline-ready Vanilla CSS tactile design system (Light + Night Majlis themes)
- `data/*.js` — Modular 60-question Arabic banks per category (`countries`, `prophets`, `companions`, `animals`, `science`, `food`)
- `questions.js` — Question bank aggregator (360 curated questions across 6 categories & 3 levels)
- `app.js` — Game engine, Service Worker registration, install prompt flow, haptics, timer & persistence
- `manifest.webmanifest` — Web App Manifest for Android standalone installation & shortcuts
- `sw.js` — Offline-first Service Worker cache
- `icons/` — Custom Android PNG icons (`192`, `512`, `maskable`, `apple-touch-icon`, `favicon`)
