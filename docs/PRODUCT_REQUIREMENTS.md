# Product requirements

| Priority | Outcome | Acceptance rule |
| --- | --- | --- |
| P0 | Adults can join and participate separately from recruitment | Direct Auth insertion enforces an 18+ declaration. Onboarding and matching use broad location only. |
| P0 | Recommendations respect declared boundaries | Three persisted slots per city-local day at most. Both people must meet each other’s preferences. Blocks and safety changes take effect immediately. |
| P0 | Connection and choices are mutual | One pair record, one response from each person per prompt, and two valid permissions per photo version. Either person can end the connection. |
| P0 | Messaging and safety work | An active pair with unlocked chat can message. Other accounts cannot read or write the conversation. A block closes access and reports reach scoped moderation. |
| P0 | Evaluators can experience realistic states | Fictional profiles, two member sessions, demo moderation, seed/reset instructions, build and deployment documentation. |
| P1 | Members control their account | Discovery pause, optional photo participation, inbox badge preference, personal-data export and account deletion. |
| P1 | The business model can be explained | A payment-free selection flow and aggregate measurement. |

## User journey

```mermaid
flowchart LR
  Landing --> Registration --> Setup --> Discovery
  Discovery --> Interest
  Discovery --> Pass
  Interest --> Mutual
  Mutual --> Icebreaker --> Scenario --> Chat
  Mutual --> TwoSkipChoices --> Chat
  Scenario --> TwoPhotoChoices --> SharedPhotos
  Mutual --> EndOrBlock
  Chat --> EndOrBlock
```

### Measurement

- **Weekly mutually engaged connections** counts each pair once in the trailing seven days when both participants completed a scenario in that period or both sent a message in that period. The query unions match IDs and scopes by cohort.
- **Onboarding completion rate** is completed profiles divided by registrations in the same signup cohort within seven days. **Activation** is completed onboarding plus a first deliberate recommendation decision within seven days.
- **Mutual connection rate** is unique pairs matched divided by eligible ordered interests, using an agreed attribution window. **First interaction rate** is matches with at least one icebreaker divided by matches. **Journey completion** is matches with two scenario answers divided by matches. Track both-skip conversations separately.
- **Meaningful conversation rate** uses the two-sender exchange as a behavioral proxy. Use qualitative opt-in feedback to learn whether this proxy means anything to users.
- **D7 / D30 retention** is the fraction returning for a core action on days 7 and 30 after onboarding. Interview successful users who leave by choice. Retention is a diagnostic alongside reported outcomes.
- **Premium conversion** in a paid pilot would count paid active users divided by eligible active users. Measure saved demo choices as stated interest separately.
- **Report rate** is reports per 100 active connections, with categories separated. **Time to resolution** is time from creation to the first resolved moderation action.

The MVP captures small first-party events and displays selected counts. Full experiment assignment, cohort dashboards, opt-in research tooling and a complete retention pipeline are future work.
