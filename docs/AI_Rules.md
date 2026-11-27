## Mandatory Cross-Platform Impact & Consistency Check

Before implementing, modifying, reviewing, or declaring ANY change complete, the AI agent MUST perform a cross-platform impact assessment.

### 1. Impact Assessment

For every change, determine whether it affects:

1. Web
2. Mobile
3. Backend/API
4. Shared business logic
5. Shared components or utilities
6. Data models, database schema, or migrations
7. Authentication and authorization
8. Permissions and roles
9. Analytics and event tracking
10. Notifications and messaging
11. Deep links and navigation
12. Third-party integrations
13. Error, loading, empty, offline, and retry states
14. Accessibility
15. Localization/internationalization
16. Tests
17. Documentation

The agent MUST inspect the relevant existing code for every affected area BEFORE implementation.

The agent MUST NOT assume that an area is unaffected without verifying it.

### 2. Web + Mobile Parity

Any feature, behavior, UI change, bug fix, validation rule, permission change, API change, data-model change, or user-facing workflow MUST be evaluated for BOTH Web and Mobile.

If the change applies to both platforms:

- Both platforms MUST be implemented or updated.
- Both platforms MUST provide equivalent functionality.
- Platform-specific UI and interaction patterns are allowed when appropriate.
- Differences in behavior MUST have a documented technical or UX reason.

Never assume that a Web implementation is sufficient because Web and Mobile share the same backend.

The complete user-facing workflow MUST be considered on both platforms.

### 3. Platform-Specific Changes

If a change intentionally applies to only one platform:

- Explicitly identify the affected platform.
- Verify that the other platform is genuinely unaffected.
- Document the reason for the platform-specific behavior when it could reasonably be expected to affect the other platform.

Do not use "not applicable" without verification.

### 4. Backend and API Changes

Every Backend/API change MUST include an impact assessment for all consuming clients.

Before changing an API contract, check:

- Web clients
- Mobile clients
- Shared SDKs/types
- Authentication/authorization
- Data models
- Existing integrations
- Tests
- Backward compatibility

Breaking API changes MUST NOT be introduced silently.

Breaking changes require an explicit migration, versioning, or backward-compatibility strategy.

### 5. Shared Business Logic

Shared business rules MUST have a single authoritative implementation whenever practical.

Do not duplicate business logic independently across Web and Mobile when it can safely be shared.

If duplication is necessary, verify that both implementations remain behaviorally equivalent.

Changes to shared business logic MUST trigger an impact review across every client.

### 6. UI/UX Consistency

New functionality should provide equivalent capabilities across Web and Mobile.

Platform-specific interaction patterns are encouraged when they improve usability, but the underlying functionality and business behavior should remain consistent.

Check:

- Navigation
- Forms
- Validation
- Loading states
- Empty states
- Error states
- Success states
- Offline behavior
- Permissions
- Accessibility
- Localization
- Responsive behavior

### 7. Analytics and Observability

When adding or changing user-facing behavior, determine whether analytics, logging, monitoring, or telemetry must also be updated.

Analytics events MUST remain consistent across Web and Mobile where they represent the same user action.

Do not introduce duplicate, conflicting, or misleading events.

### 8. Testing Requirements

Relevant tests MUST be added or updated for every meaningful behavior change.

Consider:

- Unit tests
- Integration tests
- API tests
- Web tests
- Mobile tests
- End-to-end tests
- Regression tests
- Error and edge-case tests

A bug fix SHOULD include a regression test whenever practical.

Do not remove or weaken tests simply to make a change pass.

### 9. Completion Gate

A task MUST NOT be considered complete until the following checklist has been evaluated:

- [ ] Web implemented or explicitly verified unaffected
- [ ] Mobile implemented or explicitly verified unaffected
- [ ] Backend/API impact assessed
- [ ] Shared business logic assessed
- [ ] Data models/schema assessed
- [ ] Authentication/authorization assessed
- [ ] Analytics assessed
- [ ] Notifications/deep links/integrations assessed
- [ ] Loading/error/empty/offline states assessed
- [ ] Accessibility assessed
- [ ] Localization assessed
- [ ] Relevant tests added or updated
- [ ] Cross-platform edge cases considered
- [ ] Documentation updated where necessary

### 10. Verification Failure

If the agent cannot verify whether a platform or subsystem is affected, it MUST explicitly state:

- What could not be verified
- Why it could not be verified
- What files/components/systems require verification
- Whether the task should be considered incomplete

The agent MUST NOT claim that a change is complete based on assumptions.

### 11. Final Change Report

Before declaring a task complete, the agent SHOULD provide a concise impact summary:

**Web:** Changed / Verified / Not Applicable  
**Mobile:** Changed / Verified / Not Applicable  
**Backend/API:** Changed / Verified / Not Applicable  
**Shared Logic:** Changed / Verified / Not Applicable  
**Tests:** Added / Updated / Verified  
**Analytics:** Changed / Verified / Not Applicable  
**Documentation:** Updated / Not Required

Any "Not Applicable" status MUST be based on actual inspection, not assumption.