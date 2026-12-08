---
name: Editorial Deriva
description: Independent publisher storefront for books, notes, and direct sales.
colors:
  ink: "#111111"
  paper: "#ffffff"
  sea: "#f2f2f2"
  muted: "#999999"
  line: "#dddddd"
typography:
  display:
    fontFamily: "Literata, Georgia, serif"
    fontWeight: 400
    lineHeight: 1.16
  body:
    fontFamily: "Manrope, sans-serif"
    fontSize: "17px"
    lineHeight: 1.6
rounded:
  sm: "3px"
spacing:
  sm: "8px"
  md: "16px"
  lg: "32px"
  xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    padding: "12px 24px"
---

# Design System: Editorial Deriva

## Overview

Editorial Deriva is a quiet, literary storefront: a daylight reading room for independent books from Villa Alegre. The original black-and-white identity remains primary, with a light-gray field for the hero and restrained borders for structure.

## Colors

Black ink, white paper, and light gray surfaces keep attention on book jackets and editorial writing.

- **Ink** (#111111): headings, navigation, buttons, and primary text.
- **Paper** (#ffffff): page background and button text.
- **Sea gray** (#f2f2f2): hero surface and soft tonal grouping.
- **Muted gray** (#999999): secondary information.
- **Line gray** (#dddddd): dividers and cart boundaries.

## Typography

**Display Font:** Literata (with Georgia fallback)  
**Body Font:** Manrope (with sans-serif fallback)

Literata gives books and notes a composed editorial voice; Manrope keeps navigation, metadata, and commerce controls clear.

## Layout

Content uses a centered container capped at 1280px with generous vertical sections. Book grids expose covers without heavy cards. Navigation wraps at mobile widths, and controls maintain comfortable touch targets.

## Elevation & Depth

The system is flat by default. Depth comes from tonal surfaces, book-cover imagery, and thin rules rather than shadows.

## Shapes

Controls use restrained 3px corners. Images preserve their source proportions. Borders are thin and neutral.

## Components

### Buttons

- Primary actions use black ink with white text and compact editorial padding.
- Card actions say “Añadir a mi selección” and provide immediate “Añadido a mi selección” feedback.
- Focus states remain visibly outlined for keyboard users.

### Navigation

The header uses the full Editorial Deriva SVG mark. Primary labels are Catálogo, Notas, La editorial, and Mi selección.

## Do's and Don'ts

- Do keep the logo, black-and-white identity, Spanish labels, and real book imagery prominent.
- Do keep motion restrained and optional under reduced-motion preferences.
- Don't introduce promotional claims, saturated decorative color, or generic commerce-card styling.
