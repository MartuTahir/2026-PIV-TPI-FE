# Delta for market-staff-catalog-lookups

## ADDED Requirements

### Requirement: Edit offer reads one offer by id

The edit offer page MUST load the offer with
`GET /api/market/courses/{courseId}/catalog/manage/{offerId}` and MUST NOT read the whole course
catalog.

#### Scenario: Paused offer opens in the form

- GIVEN a paused offer 42 of the course
- WHEN the professor opens its edit page
- THEN exactly one request goes to `.../catalog/manage/42`
- AND the form shows the offer with its publication data

#### Scenario: Unknown or foreign offer

- GIVEN the server answers 404 for offer 42
- WHEN the professor opens its edit page
- THEN the page shows the "offer not found" empty state, not the load error

#### Scenario: Invalid id in the route

- GIVEN the route offer id is not a positive integer
- WHEN the page loads
- THEN no request is sent and the "offer not found" empty state is shown

### Requirement: Chest prize grid pages on the server

The chest prize grid MUST request `.../catalog/manage?purpose=CHEST_PRIZE` with the search term
(`q`, debounced), the type filter (`item_type`), `page` and `size=6`, and MUST show the server page
and `total_elements` as they come, without filtering or slicing offers in the browser.

#### Scenario: Searching resets to the first page

- GIVEN the grid on page 3
- WHEN the professor types "escudo" and stops typing
- THEN one request is sent with `q=escudo&page=0&size=6&purpose=CHEST_PRIZE`
- AND the previous cards stay visible until the answer arrives

#### Scenario: Course without eligible offers

- GIVEN the server answers `total_elements=0` with no term and no type
- WHEN the prizes step shows
- THEN the "no eligible offers" empty state is shown with the create-offer link

#### Scenario: Excluded offers are explained

- WHEN the prizes step shows offers
- THEN a fixed hint says that only the offers a chest can give are listed
- AND no card is shown disabled for those reasons

#### Scenario: First page still loading

- GIVEN the first page of the grid has not arrived
- WHEN the prizes step shows
- THEN six placeholder cards of equal size fill the grid
- AND the "no eligible offers" empty state is not shown

#### Scenario: AI credits offer returned by the server

- GIVEN the server returns an AI credits offer for `CHEST_PRIZE`
- WHEN the grid shows "Todos"
- THEN the offer is shown and can be picked like any other

### Requirement: Chosen chest prizes survive paging

The chest editor MUST keep the name, icon, coin price and sold-out flag of every offer picked as a
prize, as it was when picked, so a chosen prize keeps its data, suggested rarity and warnings when
it is not on the visible page. Prizes of a saved chest MUST keep being shown and judged by their frozen copy.

#### Scenario: Prize picked on another page

- GIVEN the professor picked offer 7 on page 1 and moved to page 2
- WHEN the rarities and review steps show
- THEN offer 7 is shown with its name and icon and its rarity suggested from its price

#### Scenario: Sold-out prize warning

- GIVEN a picked offer that the server sent with stock 0
- WHEN the review step shows
- THEN the sold-out warning names that prize

#### Scenario: Saved duration boost copy

- GIVEN a draft chest whose saved prize copy is a duration boost
- WHEN the editor opens
- THEN that prize is marked as one that must be replaced, as today

### Requirement: Goal reward picker searches on the server

The goal form MUST offer the reward offers with a search field and a select fed by
`.../catalog/manage?purpose=GOAL_REWARD&q=&page=0&size=20`, MUST keep the selected offer among the
options, and MUST NOT read the whole course catalog.

#### Scenario: More matches than shown

- GIVEN the server answers `total_elements=35` for the current term
- WHEN the select shows
- THEN it lists 20 offers and a help line asks to refine the search

#### Scenario: Selected offer outside the current results

- GIVEN the professor selected offer 9 and then searched a term that does not match it
- WHEN the select shows
- THEN offer 9 is still an option and stays selected
- AND the reward preview still shows offer 9

#### Scenario: Stored reward offer no longer exists

- GIVEN an edited goal whose reward points at offer 9 and the GET by id answers 404
- WHEN the form shows
- THEN offer 9 is an option labelled as missing and its notice is shown, as today

#### Scenario: Paused stored reward

- GIVEN an edited goal whose reward offer is paused
- WHEN the form shows
- THEN the option is labelled as paused and the paused notice is shown

### Requirement: No unbounded catalog walk in market staff screens

The market screens edit offer, publish and edit chest, and publish and edit goal MUST NOT use
`CatalogManageService.catalogResource`, and `MarketplaceService.allOffers` MUST be removed. Every
new text MUST come from the es, en and pt dictionaries.

#### Scenario: Catalog of 500 offers

- GIVEN a course with 500 offers
- WHEN the professor opens the chest publish page
- THEN only the first prize page is requested (one request of size 6), not 5 pages of 100
