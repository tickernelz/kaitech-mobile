# Flow diagram

The flow screens draw the geometry the server computes. The web editor, the client portal, the A3
PDF and this app must show the same picture, so the app never lays a flow out; it renders
`ck.process.flow_document()`.

## The document

`layouts.executive`, `layouts.detail` and `layouts.swimlane` each carry a `schema` number.
This app reads schema 2 (`docs/erp_discovery-flow-diagram.md` in the Odoo repository is the
contract and `erp_discovery/models/flow_layout.py` its only implementation).

| Field | Used for |
|---|---|
| `boxes[id].shape` | `pill` for start and end, `diamond` for a decision, `rect` for a step |
| `boxes[id].lines` | the wrapped text, drawn as served; the app never re-wraps or truncates |
| `boxes[id].no`, `.system` | the step number at `x+9, y+15` and the system tag at `w-10, h-8`, both at `small` |
| `boxes[id].font`, `.line_h` | line size and baseline distance |
| `boxes[id].count` | executive group size, metadata only |
| `edges[].points` | the orthogonal polyline; the arrow head follows the last two points |
| `edges[].label_at`, `.label_w`, `.label_h` | branch label tint and left baseline |
| `edges[].back` | a back branch |
| `lanes[].y`, `.h`, `header_w` | lane bands and the lane header band |

Text placement matches the web: `rect` lines start at `x + 14` and the block centers above an
18 px system row; pills and diamonds center their lines; the system tag is right aligned.
Every box gets a hit rect of at least 120 by 88 layout units, and of 44 dp at pinch scales
where that is bigger.

Without `schema` the app keeps the old geometry and fits the text itself with the advances of
the bundled Plus Jakarta Sans (`scripts/font-metrics.mjs` regenerates
`src/features/flow/canvas/metrics.ts` from the shipped TTF). Old flows keep opening; the app
does not guess a schema it does not know.

## Interaction

`src/features/flow/canvas/FlowViewport.tsx` is shared by the flow screens and the full-screen
Discovery diagram: pan always on, pinch between fit and 3x, double tap toggles fit and 2x, and
the Fit and percentage buttons snap back. A lane legend above the canvas keeps the lane names
and roles visible while panning.
