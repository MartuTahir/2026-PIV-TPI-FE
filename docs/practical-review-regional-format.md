# Regional formatting in practical review

Dates and numbers in practical-review use RegionalFormatService from core/format. Formatting
follows the active system settings: SYS-02 selects the time zone, SYS-03 the date/time pattern,
and SYS-04 the numeric locale. Updating those settings refreshes computed values and rendered
labels without changing the interface language or reloading the attempt.

Evaluation, delivery, timeline and feedback publication timestamps use dateTime(). Review
publication labels that only show a day use date(). Missing/invalid timestamps keep the existing
empty states instead of rendering Invalid Date or throwing a RangeError.

Scores, weights, contribution metrics and run telemetry use number() with their existing
precision. Refactoring deltas retain fixed fractional digits; other scores retain their maximum
of one or two fractional digits. Telemetry counters use integer formatting. These are display
changes only: raw numeric inputs, grades, persisted values and API payloads do not change.

The pure gradeText rule receives a formatting callback from the component, keeping its
null/numeric-string/textual-grade handling separate from Angular dependency injection.

Regression tests cover configuration changes while the interface stays in Spanish, time-zone
conversion across a calendar boundary, decimal/group separators, fixed precision and empty data.
