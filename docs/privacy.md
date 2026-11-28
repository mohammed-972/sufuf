# Privacy by design

Sufuf turns a local camera stream into data-minimised doorway-crossing events and
an aggregate occupancy count. The production system must keep raw frames inside the
vision-engine process and must never save or transmit them. This document defines
the required data flow and the checks a masjid must complete before operating the
system.

Identifiable live images are personal data under UK data protection law. Viewing
or analysing them is processing even when the system does not record them. A
no-recording design reduces the privacy risk, while the organisation operating the
camera still has responsibilities for that processing. [ICO guidance on live
streaming and video surveillance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/how-can-we-comply-with-the-data-protection-principles-when-using-surveillance-systems/)

## Data lifecycle

| Data | Required handling | Persistence | Network use |
| --- | --- | --- | --- |
| Raw camera frames | Decode and analyse in engine memory only | Release as processing moves to the next frames | Never sent |
| Bounding boxes, confidence scores and temporary track IDs | Keep in engine memory for detection, tracking and crossing decisions | Discard when the track expires or the process stops | Never sent |
| Crossing events | Create only after a track crosses the configured doorway line | Retain in the API only for the documented operational period | Send only over HTTPS |
| Occupancy count | Calculate from entry and exit events | Retain the current count and any operational history approved by the operator | Return through the occupancy API |
| Debug display | Render a local silhouette view from derived detections and tracks | Do not record or save | Never streamed or exposed through a web endpoint |

A crossing-event request contains only the masjid ID in the API path, the camera
ID, the direction (`in` or `out`) and the event timestamp. The API key is sent in
the authentication header. The request must not contain a frame, crop, encoded
image, bounding box, confidence score, track ID or video-source address.

Raw frames must not reach application logs, crash reports, temporary files,
backups, object storage or monitoring services. Performance logs may contain
frame rate, processing time and aggregate event counts. They must not contain API
keys, stream credentials or signed stream URLs.

## Debug mode and test material

Debug mode is an explicit local operator action. Its default display must use a
blank canvas with silhouettes or bounding-box shapes, the counting line and the
running count. It must not display the source frame, start a network listener,
write screenshots or create a video recording.

Performance evidence and pull-request screenshots must use consented team-member
footage or suitably licensed test footage from the project test set. The team
must confirm that the footage may be published before attaching an image to a
public pull request. Debug mode must remain disabled when the production entrance
camera is unattended or its display could be seen by an audience.

## Retention and access

Raw frames and per-frame derived data have no retention period because they are
not stored. The operator must set and document retention periods for crossing
events, aggregate history and operational logs. The period should be the shortest
one that meets the live-occupancy purpose. UK data protection law does not set a
single retention period for surveillance data. The stated purpose determines what
is necessary. [ICO guidance on the data protection principles](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/how-can-we-comply-with-the-data-protection-principles-when-using-surveillance-systems/)

Limit access to the engine configuration, camera source and API administration to
named operators who need it. Keep API keys out of the repository and logs, store
them using the deployment platform's secret mechanism, rotate them when staff or
devices change, and revoke them after a suspected disclosure. Use HTTPS for the
event API outside local development.

## Responsibilities before deployment

The masjid or other organisation that decides why and how Sufuf is used should
record who acts as controller and who is responsible for enquiries. If multiple
organisations jointly decide the purpose and operation, they should document their
respective roles. [ICO accountability guidance for video surveillance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/what-are-our-responsibilities-in-terms-of-accountability/)

The operator must define the purpose before switching on the camera. For Sufuf,
the intended purpose is to calculate live occupancy from doorway crossings. The
system must not identify people, recognise faces, infer religious belief or use
the stream for staff monitoring, security investigations or another incompatible
purpose.

The operator must identify and document an Article 6 lawful basis that fits its
own circumstances. Consent is often difficult to rely on for surveillance in a
publicly accessible space, so the operator should assess the available lawful
bases rather than assume that entering the building supplies consent. It must also
record why camera-based counting is necessary, whether a less intrusive method
could achieve the purpose, and why the chosen camera position is proportionate.
[ICO guidance on lawfulness, fairness and transparency](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/how-can-we-comply-with-the-data-protection-principles-when-using-surveillance-systems/)

A visit to a place of worship does not by itself always make the footage special
category data. The operator must avoid inferring a person's beliefs or treating a
person differently on that basis. If its intended processing does make such an
inference, it must identify an Article 9 condition as well as its Article 6 basis.
The religious setting still warrants careful assessment of fairness and the harm
that disclosure could cause. [ICO guidance on special category
inferences](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/special-category-data/what-is-special-category-data/)

Complete and record a Data Protection Impact Assessment when the planned use is
likely to create a high risk to people. Video analytics, systematic entrance
monitoring and the context of a place of worship should form part of the screening
decision. If the operator concludes that a DPIA is not required, it should record
the reasons. If a DPIA identifies a high risk that cannot be reduced, the operator
must consult the ICO before processing begins. [ICO accountability and DPIA
guidance](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/what-are-our-responsibilities-in-terms-of-accountability/)

Aim the camera tightly at the doorway crossing area. Avoid pavements, neighbouring
property, prayer areas and places where people have a heightened expectation of
privacy. Disable audio capture. Recheck the field of view after the camera is
moved. [ICO CCTV guidance for small
organisations](https://ico.org.uk/for-organisations/advice-for-small-organisations/cctv-and-dashcams/cctv-for-your-organisation-things-you-need-to-do/)

Check whether the controller must register and pay the data protection fee. Some
controllers are exempt, so the operator should use the ICO assessment for its own
circumstances. [ICO data protection fee
guidance](https://ico.org.uk/for-organisations/data-protection-fee/data-protection-fee/)

## Signage and privacy information

Place a clear sign before a person enters the camera's field of view and reinforce
it near the monitored entrance where useful. The sign should say that camera-based
people counting is operating, identify the organisation responsible, explain the
live-occupancy purpose and give a website, email address or telephone number for
privacy questions. It should link to a fuller privacy notice that covers the data
flow, lawful basis, retention, recipients and individual rights. Website
information alone does not replace visible signage. [ICO guidance on surveillance
transparency and signage](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/how-can-we-comply-with-the-data-protection-principles-when-using-surveillance-systems/)

## Requests and complaints

Publish a contact route and assign a person to handle access, objection, erasure
and restriction requests. Sufuf should have no stored image to retrieve, but the
operator must check the actual system and backups before responding. It should
explain that frames are processed transiently, identify any event or account data
that falls within the request, and respond within the applicable time limit. Keep
a record of the request and the response without creating a copy of the camera
stream. [ICO checklist for limited CCTV
systems](https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/cctv-and-video-surveillance/guidance-on-video-surveillance-including-cctv/checklist-for-limited-cctv-systems/)

## Incident handling

If image data is unexpectedly saved, transmitted or exposed, stop the affected
camera or process, restrict access, preserve non-image diagnostic evidence, rotate
affected credentials and notify the named privacy contact. Record what happened,
what data and people may be affected, the likely consequences and the corrective
actions.

The controller must assess whether the incident is a personal data breach and the
risk it creates. A breach that is likely to risk people's rights and freedoms must
be reported to the ICO without undue delay and, where feasible, within 72 hours of
awareness. A high risk to affected people also requires notification to them
without undue delay. Keep a record of every personal data breach, including a
reasoned decision when it is not reported. [ICO personal data breach
guide](https://ico.org.uk/for-organisations/report-a-breach/personal-data-breach/personal-data-breaches-a-guide/)

## Operator checklist

Before deployment

- [ ] Name the controller, responsible operator and privacy contact.
- [ ] Record the live-occupancy purpose and the Article 6 lawful basis.
- [ ] Assess necessity, proportionality and less intrusive alternatives.
- [ ] Complete a DPIA or record the DPIA screening decision.
- [ ] Check whether an Article 9 condition is required for the planned processing.
- [ ] Check ICO registration and data protection fee requirements.
- [ ] Confirm that the field of view is limited to the doorway and audio is off.
- [ ] Install visible signage before the camera's field of view.
- [ ] Publish the full privacy information and request contact route.
- [ ] Set event and log retention periods and deletion procedures.
- [ ] Store API and stream credentials outside the repository and logs.
- [ ] Confirm that production debug mode is disabled.
- [ ] Test with consented or licensed footage rather than worshipper footage.

During operation

- [ ] Review the camera angle, access list, retention and ongoing necessity regularly.
- [ ] Check logs and API payloads after releases for unexpected image data or secrets.
- [ ] Keep the request and incident procedures available to staff.
- [ ] Reassess the DPIA when the purpose, camera coverage, model or recipients change.

## Engineering review before closing issue 17

- [ ] Production paths contain no frame or crop writes, image encoding, video writers or image uploads.
- [ ] The API client accepts structured crossing events and cannot accept image data.
- [ ] Debug output is local and silhouette-only, with no network listener or recording.
- [ ] Logs contain performance metrics and aggregate counts only.
- [ ] Automated tests capture outbound requests and assert the exact permitted fields.
- [ ] A repository-wide review confirms that no image leaves the engine process.
