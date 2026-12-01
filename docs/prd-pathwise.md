# PathWise — Product Requirements Document

Version 1.0 | December 1, 2026 | Draft for team review

## 1. Product purpose and scope

PathWise explores how street conditions could inform walking-route choices. The long-term audience is students and other pedestrians who want to understand route trade-offs, especially at night. The current product is a classroom demonstration that classifies one simulated street segment. It does not navigate users or measure actual street safety.

This PRD defines a small next release that the team can reasonably build with the existing React and Flask application. It also preserves the broader roadmap without making those future features delivery commitments. All additions below are proposed until the team agrees on scope and ownership.

### Problem and users

- Future pedestrian: wants understandable information about alternative walking options, rather than an unexplained safety label.
- Current demo user: wants to try sample street conditions and understand the model result without finding five numbers independently.
- Team member or instructor: wants a repeatable demonstration with clear inputs, outputs, limitations, and acceptance checks.

### Goals for the next release

- Make the existing classification easier to try and explain.
- Let a user compare two simulated segments using the existing model.
- Keep the app usable when the optional database preview is unavailable.
- Preserve the current model and API contracts; avoid new infrastructure.

### Explicit non-goals

The next release will not include real navigation, a map provider, GPS tracking, accounts, emergency assistance, live incident feeds, user-submitted reports, model retraining, or a numerical safety probability. A simulated comparison must not be presented as a verified safer walking route.

### Sources and status basis

Current implementation: PathWise-app commit `d9c618c`, including `frontend/src/App.jsx`, `app.py`, `prediction.py`, and `fitted_model.json`. Product direction: the team's three-slide “PathWise Feature Identification and Roadmap” deck. Delivery approach: “Team React and PRD walkthrough.” This document reflects inspected code, not a confirmation of Railway availability or every teammate's progress.

## 2. Existing product baseline

### Implemented today

- React/Vite single-page frontend with five editable numerical inputs and a classification button.
- Flask classification endpoint that standardizes inputs and selects the nearest of three stored K-means centroids.
- Results containing a pattern name, a fixed model rule, a demo action, and synthetic-data limitations.
- Input rejection for missing, nonnumeric, negative, or non-finite feature values.
- PostgreSQL preview of up to three rows and three columns from `public.complaints`, when a working connection is configured.
- A health endpoint, Vite API proxy, and a Dockerfile that builds React and serves the production files through Flask.

### Important boundaries

The model uses parameters associated with 300 synthetic NYC-like street records. It returns Quiet residential, Busy & bright, or Dark & high-risk. Only the last category maps to AVOID at night. These labels and the action mapping do not establish real-world risk.

The database preview is independent of classification. Complaint records are not automatically converted into model inputs. There is no street network, route search, departure-time input, incident monitoring, or persistent user history. Local React classification has been verified; local database access remains unavailable without DATABASE_URL. The model artifact's exact agreement with a fresh training run remains to be verified separately.

## 3. Next release: small, independent features

Release label: V2 Demo. Priority P0 means preserve existing behavior; P1 means proposed next-release work; P2 means optional later work. Deliver each P1 feature independently. If time is limited, deliver F1 and F2 first and defer F3.

### F0 — Preserve classification and database independence (P0)

The existing five-input workflow must continue to work. A database error must remain confined to the preview area. Show that the preview is unavailable without implying that model classification is unavailable.

Acceptance: the default input returns Dark & high-risk and AVOID at night; all three known example types still classify correctly; invalid submissions show a readable error; an unavailable database does not block classification.

### F1 — Example inputs and reset (P1)

Add a labeled example selector above the form and a Reset button. Examples are fabricated teaching inputs, not real locations. Loading an example fills all five fields but does not automatically classify it. Users may edit any value before submitting.

Example order: incidents/month, lights/100m, people/hour, open businesses, subway distance in meters.

- Quiet residential example: 1.2, 3.5, 40, 1, 600.
- Busy and bright example: 2, 6, 220, 8, 250.
- Dark street example: 5.5, 1.8, 30, 0, 700.

Acceptance: each selection fills the exact five values; submitting each unchanged example returns its corresponding current cluster; Reset restores the existing default values of 5.5, 1.8, 30, 0, 700 and clears the old result; editing inputs marks any previous result as out of date until resubmission.

### F2 — Readable result card (P1)

Replace the single result sentence with a card containing Pattern, Model rule, Demo action, and a short “How this works” explanation. Explain that the app matches five standardized inputs to a stored cluster, then applies a predefined rule. Do not claim that one feature caused the result or that the model supplies a confidence percentage.

Acceptance: the card shows the values returned by the API; the synthetic-data notice remains visible; loading and failure states are readable; submission is disabled while its request is pending and enabled afterward; changing inputs cannot leave an old result presented as current. Labels must remain understandable without relying only on color.

### F3 — Compare two simulated segments (P1, deferrable)

Add a Compare mode on the same page with Segment A and Segment B forms using the same five inputs. A Compare button sends one existing classification request per segment. Show their input summaries, pattern names, and model rules side by side on wide screens and stacked on narrow screens.

Acceptance: valid forms produce two correctly labeled results; a segment marked AVOID at night is visibly distinguished from one marked OK to route; equal rules show “Both receive the same demo rule”; no tie-breaker or safest-route ranking is invented. Invalid input blocks comparison. If one request fails, label that side as unavailable and do not display a combined conclusion. Editing either form clears or marks the comparison as stale. No data persists after page reload.

## 4. User flow, data, and API contracts

### Screen and user flow

Use one page: title and demo notice, Single segment / Compare controls, input area, results, and the separate database preview. A user loads an example or enters values, submits, reads the result, and optionally compares a second segment. Keep the layout simple; no dashboard or extra navigation is required.

### Data and storage

Retain the five existing feature keys and units: `night_crimes_per_month` (incidents/month), `streetlights_per_100m` (lights/100 m), `night_foot_traffic_per_hr` (people/hour), `open_businesses_night` (count), and `dist_to_subway_m` (meters). Inputs must be finite and non-negative; the business-count control uses whole-number steps. No new feature ranges or model features are introduced.

Store examples in frontend code and form/results in React state. No new database table, account, location permission, or saved preference is needed. Keep DATABASE_URL on the server and outside Git. The Word document is a review copy; the Markdown PRD is the editable source of truth.

### Existing API contracts to preserve

- POST `/api/segment`: JSON object containing the five feature keys. Example request: `{"night_crimes_per_month":5.5,"streetlights_per_100m":1.8,"night_foot_traffic_per_hr":30,"open_businesses_night":0,"dist_to_subway_m":700}`.
- Successful classification: HTTP 200 with `cluster_id`, `segment_pattern`, `model_decision`, `demo_action`, `data_scope`, and `disclaimer`. The example above returns cluster 2, Dark & high-risk, and AVOID at night.
- Classification failure: HTTP 400 with `{"error":"message"}` for input problems. The current implementation also maps some model-schema errors to 400; unexpected model failures return 503. The UI must handle either without exposing a traceback.
- GET `/api/sample`: no request body. HTTP 200 with `{"columns":[...],"rows":[...]}`; an empty table may return no rows. Missing configuration or database access failures return HTTP 503 with an error message.
- GET `/health`: no request body; HTTP 200 with `{"status":"ok"}`. This checks application responsiveness, not database or model readiness.

F1 and F2 require no new endpoint. F3 calls POST `/api/segment` twice and must keep each response associated with its original segment. It does not aggregate model results into a new risk score.

## 5. Future roadmap — optional, not release commitments

The slides prioritize proactive routing and time/environment adaptation first, followed by incident alerts, personalized profiles, hazard rerouting, and bias considerations. The sequence below accounts for implementation dependencies. Transparency begins now; more complex features require separate feature PRDs before development.

### Proactive Safety Routing

First possible extension: compare two predefined synthetic routes, each represented by a small list of segments. Show the count of segments assigned AVOID at night rather than a claimed safety percentage. Real origin-to-destination routing is a later project requiring a road network, a routing method or provider, and an agreed scoring rule. F3 is preparation for this direction, not delivery of routing.

### Time-of-Day and Environmental Adaptability

Later, consider a departure-time selector and a small demonstration of a known closure. The existing model has night-specific features and cannot support credible daytime conclusions merely by changing a label. Proceed only after defining appropriate data and rules; synthetic examples must remain clearly labeled.

### Personalized Risk Profiles

Once route alternatives exist, consider one simple preference such as shorter travel time versus fewer flagged segments. Keep preferences in the current session initially. Define how the preference changes route ordering before building it; do not add accounts or collect sensitive personal profiles for this purpose.

### Incident Alerts

Begin, if needed, with a manually maintained demonstration list showing source, location, and update time. Call it an incident list, not real-time alerts. A live feed requires a usable source, freshness checks, location matching, and outage behavior. User reports require a review process and remain out of scope for V2 Demo.

### Hazard-Avoidance Rerouting

Only attempt after route alternatives and reviewed hazard information exist. A first prototype may let the user mark a simulated segment unavailable and select a predefined alternative. If none exists, show “No alternative available.” Continuous GPS-based rerouting is not planned for the next release.

### Fairness, Transparency, and User Control

Treat the slide's “Avoids Algorithmic Bias” as an evaluation objective, not a guarantee. Explain data limits, avoid claiming that complaint volume alone establishes danger, and let users inspect inputs. Before using real data, review coverage, reporting differences, and outcomes across areas; multiple sources and user weights do not by themselves prove fairness. Document findings before presenting real route recommendations.

## 6. Delivery plan and definition of done

### Small implementation packages

- Package A: F1, example inputs and reset. Frontend only.
- Package B: F2, readable results and request states. Frontend only.
- Package C: F3, two-segment comparison. Frontend only; defer if time is limited.

Assign one owner to each selected package and coordinate edits to the shared React component. For the classroom workflow, turn each selected package into a short feature-specific PRD before implementation. This product PRD does not mean one student must build the entire roadmap. Do not change `prediction.py` or `fitted_model.json` for these packages.

### Release checks

- All acceptance criteria for selected packages pass in the browser.
- The three documented examples still return the expected patterns.
- Invalid input, pending requests, API failure, and unavailable database states are checked.
- Forms and result cards work with keyboard controls and at approximately 375 px and desktop width without horizontal overflow.
- The React production build succeeds; the built page and model request work through Flask.
- After team changes are integrated, repeat the selected feature checks and verify the public Railway page before calling the release deployed.

### Success measures

Technical target: every selected acceptance check passes. Usability target: at least two teammates unfamiliar with the new UI can load an example, classify it, and explain what the result does and does not mean without developer help. If F3 ships, both testers can complete a comparison and identify when the two segments have the same rule. Record outcomes manually; analytics infrastructure is unnecessary. These are proposed release targets, not measured results.

### Decisions before implementation

Confirm which P1 packages fit the available time and who owns each. Confirm whether a working database preview is required for the classroom demonstration and who supplies the connection. Separately assign verification of the model artifact's provenance. Keep future route data, provider selection, and real-world effectiveness claims outside this release until the team has evidence and capacity to address them.
