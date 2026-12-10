Feature: Open Pages without a browser access code
  Scenario: Browse and change sites without a code
    Given the operator's Pages provider is reachable
    When a person opens Pages
    Then the workspace lists the provider's sites without a code field
    And approved folders may be published and removed from the workspace

  Scenario: Show the missing provider
    Given the Pages provider is missing
    When a person opens Pages
    Then the server reports Hosting unavailable without asking for a code

  Scenario: Keep mutation and agent boundaries
    Given the Pages workspace is open
    Then workspace mutations without the required header or with cross-site metadata are refused
    And agent routes still require their configured bearer
