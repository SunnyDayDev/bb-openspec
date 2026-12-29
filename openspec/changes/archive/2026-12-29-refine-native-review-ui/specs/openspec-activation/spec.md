## ADDED Requirements

### Requirement: Identify the OpenSpec tab

The fixed tab SHALL pair the OpenSpec name with the checked book used for review mentions.

#### Scenario: Scan the panel strip

- **WHEN** a qualifying tab is active or inactive in either BB theme
- **THEN** its book inherits the host size and color and the OpenSpec name remains available

#### Scenario: Render plugin branding independently

- **WHEN** BB uses the plugin mark without the app icon registry
- **THEN** the mark still shows the same checked book without a generic bolt

## MODIFIED Requirements

### Requirement: Display English interface text

The plugin SHALL present English interface messages by default, fill missing translations from English and preserve embedded document text.

#### Scenario: Missing language

- **WHEN** a requested locale is invalid or its language is unsupported
- **THEN** the plugin falls back to English without changing Unicode names or OpenSpec keywords

#### Scenario: Incomplete resources

- **WHEN** an interface translation supplies a long label but omits another message
- **THEN** the full supplied label remains available and the missing message uses English, including plural forms and regional number formatting
