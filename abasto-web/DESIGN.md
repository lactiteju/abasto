---
name: B2B standard (customer store)
description: The /tienda store is a standard B2B catalog (filter sidebar, photo-first product cards, sticky order panel) in the company palette: raspberry, plum and warm cream, 1px borders.
colors:
  cream: "#fff8f0"
  cream-deep: "#f6efe6"
  card: "#ffffff"
  ink: "#2a1d33"
  ink-soft: "#503f45"
  muted: "#6f6366"
  raspberry: "#c81d4e"
  raspberry-hover: "#a8173f"
  raspberry-tint: "#f8e8ee"
  plum: "#5b2a86"
  plum-ink: "#4a2670"
  plum-tint: "#f1eaf6"
  line: "#ede3d6"
  line-strong: "#e4d8ca"
  control: "#9c8f92"
  danger: "#a3173f"
  danger-tint: "#fbeae7"
  ok: "#2f6b5a"
  ok-tint: "#e9f4ef"
  low: "#7d5a14"
  low-tint: "#fff0d1"
typography:
  title:
    fontFamily: "Inter, 'Segoe UI', Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.2
  name:
    fontFamily: "Inter, 'Segoe UI', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 600
    lineHeight: 1.35
  price:
    fontFamily: "Inter, 'Segoe UI', Arial, sans-serif"
    fontSize: "20px"
    fontWeight: 650
    lineHeight: 1
    fontFeature: "tabular-nums lining-nums"
  body:
    fontFamily: "Inter, 'Segoe UI', Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Inter, 'Segoe UI', Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 600
rounded:
  control: "10px"
  panel: "16px"
  pill: "999px"
spacing:
  cell: "8px"
  strip-x: "12px"
  gutter: "16px"
components:
  button-primary:
    backgroundColor: "{colors.raspberry}"
    textColor: "#ffffff"
    rounded: "{rounded.control}"
    height: "48px"
  button-add:
    backgroundColor: "{colors.card}"
    textColor: "{colors.raspberry}"
    rounded: "{rounded.control}"
    height: "44px"
  product-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "14px"
  segmented:
    backgroundColor: "{colors.cream-deep}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.control}"
    height: "44px"
  stepper:
    backgroundColor: "#ffffff"
    textColor: "{colors.plum-ink}"
    rounded: "{rounded.control}"
    height: "44px"
  field:
    backgroundColor: "#ffffff"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    height: "48px"
---

# Design System: B2B standard

**Scope: the customer store only (`/tienda`, `/tienda/pedidos`, `/tienda/entrar`, the cart sheet and the cancel dialog). Store styles live in `src/modules/store/styles/store.css`; global tokens and the staff console are untouched.**

## Overview

A familiar wholesale catalog (the bar is Mercado Libre / Amazon Business, Shopify B2B, Faire): filters on the left, photo-first product cards in the middle, a sticky order panel on the right. The company palette is untouched: raspberry for the one action, plum for structure and selection, warm cream ground, white cards. Product truth comes first: price and availability are per warehouse, never exact quantities; an order is a reservation picked up and paid at the warehouse.

## Colors

Unchanged palette (see the frontmatter). Raspberry marks the next action (Agregar, Revisar y apartar) and picked quantities; plum marks selection (selected filter, selected presentation) and focus; cream is the page ground; white is the card. Status text: green Disponible, amber Pocas pill, muted Agotado pill. All text is at least 4.5:1.

## Typography

Console stack (Inter, Segoe UI, Arial). Product name 15px semibold, two lines reserved; brand 13px muted below it; price 20px tabular lining numerals in plum ink; per-piece price 13px muted; body 14-15px; page and panel titles 18-28px bold. No eyebrows and no uppercase.

## Layout

Container `max-w-[1360px]`, centered. From 1024px: 232px filter sidebar (sticky), catalog (toolbar with a large search and the product count, then `repeat(auto-fill, minmax(210px, 1fr))`, 3-4 columns), 340px sticky order panel. Phone: warehouse row, brand and category chip rows (horizontal scroll), search with count and "Ocultar agotados", a 2-column grid, a pinned order bar. Grid items stretch; every card has the same height.

## Elevation & Depth

Declared once: a 1px `line` border on cards and panels, never border plus shadow. Only floating things (pinned phone bar, login card) carry a soft shadow. No glass, no gradients. Radii: controls 10px, cards 14px, panels 16px. Motion is short ease-out and static under `prefers-reduced-motion`.

## Components

- **Filter sidebar:** Marca and Categoría (only if more than one) as option lists with counts; selected is plum tint with plum-ink text; no extent bars. "Ocultar agotados" is a checkbox (local state). On the phone the same options are chips.
- **Product card:** square white photo area (`object-contain`, padding; a large plum-tint monogram when the image is missing or broken); sold-out products dim the photo and show an "Agotado" badge on it. Name (clamped to 2 lines, fixed height), brand, segmented presentation selector when there is more than one presentation ("Pieza | Caja ×24"; the piece count and "$x.xx/pza" appear only when the data proves it, otherwise nothing is invented), price of the chosen presentation, availability, one action.
- **Availability:** Disponible is small green text without a pill; Pocas is an amber pill; Agotado is a muted pill (or the badge and the disabled button on a fully sold-out product). The word is always printed.
- **Action:** full-width "Agregar", raspberry outline on white (tint on hover); after adding it becomes a full-width typed stepper; sold out is a disabled "Agotado". Aria-labels carry product and presentation. Focus is a 3px plum outline.
- **Warehouse picker:** a visible-bordered white select labelled "Recoges en" with the helper "Precios y existencias de este almacén" (hidden on the phone).
- **Order panel ("Tu pedido"):** title and "Recoges en {almacén}", lines with compact steppers, simple empty state (basket icon, "Aún no agregas productos", one line), total and the reservation sentence always visible, primary "Revisar y apartar". Phone: pinned bar "Tu pedido" with "Ver pedido"; the cart sheet uses the same wording.
- **Buttons, fields, orders, reservation tag, login:** unchanged from the previous system (primary raspberry 48px, outline, danger; 48px fields; ordered tags in Mis pedidos).

## Do's and Don'ts

### Do:

- **Do** print availability and order status as words.
- **Do** keep prices tabular and left-aligned in the same slot on every card.
- **Do** build colours from the console tokens via the `st-*` names in `store.css`.
- **Do** keep the pickup warehouse and the "reserve, not pay" sentence visible.

### Don't:

- **Don't** add filled raspberry "+" buttons per presentation, repeated availability pills, eyebrows above names, or the category on every card.
- **Don't** stack a border and a shadow, or add gradients or glass.
- **Don't** show exact quantities or invent piece counts.
- **Don't** change global tokens or carry store-only classes into the staff console.
