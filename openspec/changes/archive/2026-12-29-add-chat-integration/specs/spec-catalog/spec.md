## ADDED Requirements

### Requirement: Attach on explicit review

Current session SHALL include a specification or entire active change after successful Add to Chat and mark the exact reviewed document as touched.

#### Scenario: Review from All specs

- **WHEN** a reviewer adds feedback once or repeatedly on a document from All specs
- **THEN** the member appears once, with the reviewed path marked alongside any other confirmed touches
- **AND** sending or removing feedback leaves membership intact

#### Scenario: Cancel or fail

- **WHEN** the reviewer cancels or draft insertion fails
- **THEN** no review attachment or touch is created

#### Scenario: Attachment failure

- **WHEN** the session cannot save after draft insertion
- **THEN** the review stays in the draft and the viewer reports the separate failure with a recovery action
