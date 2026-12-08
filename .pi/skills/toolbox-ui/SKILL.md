---
name: toolbox-ui
description: Design and review Datafordeler toolbox screens and flows for visual clarity, responsive behavior and accessibility. Use for layout, copy, navigation, field pickers, forms, editors and any visible change.
---

# Toolbox UI

1. Define the visitor's first useful outcome and walk the shortest route to it. For the GraphQL link builder, the first useful outcome is a valid, easy-to-copy link. Keep essential context visible while people select fields, edit the request and verify the link.
2. Use a clear heading and action hierarchy. Keep related fields and feedback together. Match the toolbox's existing typography, spacing and visual states when they exist. Add help text where it answers a real question, such as how a filter is formatted or whether a link contains a key.
3. Review loading, empty, error, success and copy states. Label inputs and icon buttons, show which element has keyboard focus, and make errors identify what to fix. Use text or another non-color cue for state. Check text contrast against WCAG 2.2 AA.
4. Use the built site under the GitHub Pages path. Check a narrow phone viewport around 390 px and a desktop viewport around 1440 px. Walk the primary flow with the keyboard. Check that the page fits horizontally and that an editor or long value can scroll within its own area when needed.
5. Where browser tools are available, capture and inspect both viewport screenshots and check the console. Report the exact flow and viewport sizes verified. Record each visual, keyboard or accessibility check you could not perform.

[WCAG 2.2 quick reference](https://www.w3.org/WAI/WCAG22/quickref/)
