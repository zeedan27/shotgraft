---
name: shotgraft Studio
description: A light table for judging mockups, with every option shown as a real render on a strip of film.
---

<!-- SEED: established with the user before implementation; re-run /impeccable document once there's code to capture the actual tokens and components. -->

# Design System: shotgraft Studio

## Overview

**Creative North Star: "The Contact Sheet"**

A photographer compares small prints on a light table and circles the keeper. The Studio does the same with mockups: options are real renders of the user's own screenshot, never icons or names alone. The world supplies type, palette, density, and one signature. Layout, navigation, and controls stay standard for a web editor.

- **Signature:** the chosen option is circled in red grease pencil. The mark means "selected" and nothing else.
- **Imagery:** only the user's screens and real renders. No stock pictures, illustrations, or film props.
- **Motion:** state changes only, 150–250 ms. The one authored moment is the pencil mark drawing itself around a new choice. With reduced motion it appears at once.

## Colors

Strategy: neutral light ground, one black region that owns the options, and two warm colours with fixed jobs. The use scene is a desk beside an editor and a GitHub tab, where a pale neutral ground lets people judge image colours fairly. The Studio has one appearance; the Dark and Light switch changes the mockup only.

Values come from the approved sketch and may be tuned during the build if the contrast still passes.

| Role           | Value     | Job                                                         |
| -------------- | --------- | ----------------------------------------------------------- |
| Light table    | `#e3e9eb` | Page ground, header, side columns                           |
| Lit surface    | `#fbfdfd` | Preview area and text fields                                |
| Ink            | `#15181a` | Text, focus rings, slider and checkbox fill                 |
| Muted ink      | `#4a5459` | Supporting text (6.3:1 on the table)                        |
| Control edge   | `#6f7d83` | Field and button borders (3.5:1 on the table)               |
| Film           | `#12110f` | The options strip only                                      |
| Film text      | `#c9c5bc` | Inactive tabs on film                                       |
| Edge print     | `#ffb04a` | Option labels on film (10.4:1)                              |
| Cursor orange  | `#ff9f1c` | Wordmark cursor and the one primary action, with dark text  |
| Grease pencil  | `#ff3b24` | Selection mark on film only (5.3:1)                         |
| Error          | `#b3200e` | Error text and icons on light surfaces, always with wording |

## Typography

One family, Archivo, at two widths. Normal width carries the interface; the condensed width appears only as edge print on the film strip. JetBrains Mono ExtraBold is used only for the wordmark, and a regular monospace only for commands, Markdown, and terminal text. Numbers that change use tabular figures. Fonts ship inside the package; nothing loads from a network.

Fixed sizes, not fluid: roughly 13, 14, 15, and 18 px. Hierarchy comes from weight and position.

## Layout

- The preview is always the largest thing on screen.
- Work areas sit on one shared module: screens on the left, preview in the centre, fine controls on the right, options along the bottom.
- Options pack tightly in whole cells, and a partly visible cell shows that more follow.
- Narrow windows make the side columns smaller before the preview. Type never shrinks.

## Elevation & Depth

Flat. Areas separate by ground colour, never by shadow, because shadows belong to the user's mockup. Menus and dialogs may use one soft offset shadow.

## Shapes

Small, quiet corners: about 10 px on the preview area, 7–8 px on controls, none on film frames. The grease pencil mark is the only irregular shape.

## Do's and Don'ts

- **Do** show a real render wherever an option changes the picture.
- **Do** pair every colour signal with a shape, icon, or words.
- **Do** crop option renders to the part that differs.
- **Don't** add sprocket holes, paper texture, film grain, or camera icons to the interface.
- **Don't** use the grease pencil for errors, notes, or decoration.
- **Don't** tint the surroundings of the preview or place controls over it.
- **Don't** use a second filled primary button in the same view.
