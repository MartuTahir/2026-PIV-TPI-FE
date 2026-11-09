import { languageDefinition } from './language-registry';
import { WorkspaceFileDto } from './practical-challenges.models';
import { sampleLines } from './sample-java-scaffold';
import { REFACTORING_SAMPLE_POLICY_PATH } from './sample-refactoring.fixture';

/** File the editor opens after the C# refactoring sample is loaded: the one the student has to refactor. */
export const CSHARP_REFACTORING_SAMPLE_MAIN_PATH = 'src/Exercise/TicketPricer.cs';

/** Reference refactoring of the sample, kept on the hidden tests branch like the base template's reference. */
export const CSHARP_REFACTORING_SAMPLE_REFERENCE_PATH = 'tests/reference/TicketPricer.cs';

/** Fully qualified names of the hidden regression classes, as `tests/grading.yml` selects them. */
const PRICE_TABLE_CLASS = 'Exercise.Hidden.TicketPriceTableTests';
const CATEGORY_RULES_CLASS = 'Exercise.Hidden.TicketCategoryRulesTests';

/** Content of a project file the C# registry already scaffolds, so the sample never copies its build setup. */
function scaffoldedFile(path: string): string {
  const file = languageDefinition('CSHARP').scaffolding.find(entry => entry.path === path);
  if (!file) throw new Error(`The C# scaffolding has no ${path}`);
  return file.content;
}

/**
 * Prepared C# refactoring sample (ticket price table), the equivalent of the Java one. The starter is correct and
 * passes every visible and hidden regression test, but it is deliberately repetitive and deeply nested. A
 * refactoring that keeps the behavior and simplifies the code meets `tests/refactoring.yml`; one that changes a price
 * fails a regression test. It follows the layout of the C# language definition: the student edits
 * `src/Exercise/`, the visible tests live in `visible/` and the hidden ones in `tests/hidden/`. Every call returns
 * fresh objects.
 *
 * @param readme assignment text for the student, already translated (it lives in the i18n dictionaries)
 */
export function buildCsharpRefactoringSample(readme: string): readonly WorkspaceFileDto[] {
  return [
    { path: 'README.md', content: readme },
    {
      path: 'src/Exercise/Exercise.csproj',
      content: scaffoldedFile('src/Exercise/Exercise.csproj'),
    },
    {
      path: CSHARP_REFACTORING_SAMPLE_MAIN_PATH,
      content: sampleLines(
        'namespace Exercise;',
        '',
        '// Prices a ticket in cents. The behavior is correct; the code is the part that has to improve.',
        'public static class TicketPricer',
        '{',
        '    // Returns the price of a ticket. A negative age is rejected.',
        '    public static int PriceCents(int age, bool student, bool weekend, bool member)',
        '    {',
        '        if (age < 0)',
        '        {',
        '            throw new ArgumentException("The age cannot be negative", nameof(age));',
        '        }',
        '        int price;',
        '        if (age < 12)',
        '        {',
        '            if (weekend)',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 600 + 100 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 600 + 100;',
        '                }',
        '            }',
        '            else',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 600 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 600;',
        '                }',
        '            }',
        '        }',
        '        else if (age >= 65)',
        '        {',
        '            if (weekend)',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 800 + 100 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 800 + 100;',
        '                }',
        '            }',
        '            else',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 800 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 800;',
        '                }',
        '            }',
        '        }',
        '        else if (student)',
        '        {',
        '            if (weekend)',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 900 + 200 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 900 + 200;',
        '                }',
        '            }',
        '            else',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 900 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 900;',
        '                }',
        '            }',
        '        }',
        '        else',
        '        {',
        '            if (weekend)',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 1200 + 200 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 1200 + 200;',
        '                }',
        '            }',
        '            else',
        '            {',
        '                if (member)',
        '                {',
        '                    price = 1200 - 100;',
        '                }',
        '                else',
        '                {',
        '                    price = 1200;',
        '                }',
        '            }',
        '        }',
        '        return price;',
        '    }',
        '}',
      ),
    },
    {
      path: CSHARP_REFACTORING_SAMPLE_REFERENCE_PATH,
      content: sampleLines(
        'namespace Exercise;',
        '',
        '// Reference refactoring: same prices, one base price and two adjustments.',
        'public static class TicketPricer',
        '{',
        '    private const int MemberDiscountCents = 100;',
        '',
        '    public static int PriceCents(int age, bool student, bool weekend, bool member)',
        '    {',
        '        if (age < 0)',
        '        {',
        '            throw new ArgumentException("The age cannot be negative", nameof(age));',
        '        }',
        '        var (basePrice, surcharge) = age switch',
        '        {',
        '            < 12 => (600, 100),',
        '            >= 65 => (800, 100),',
        '            _ => student ? (900, 200) : (1200, 200),',
        '        };',
        '        return basePrice + (weekend ? surcharge : 0) - (member ? MemberDiscountCents : 0);',
        '    }',
        '}',
      ),
    },
    {
      path: 'visible/VisibleTests.csproj',
      content: scaffoldedFile('visible/VisibleTests.csproj'),
    },
    {
      path: 'visible/TicketPricerTests.cs',
      content: sampleLines(
        'using Microsoft.VisualStudio.TestTools.UnitTesting;',
        '',
        '[assembly: DoNotParallelize]',
        '',
        'namespace Exercise.Visible;',
        '',
        '[TestClass]',
        'public sealed class TicketPricerTests',
        '{',
        '    [TestMethod]',
        '    public void AnAdultPaysTheFullPriceOnAWeekday() =>',
        '        Assert.AreEqual(1200, TicketPricer.PriceCents(30, false, false, false));',
        '',
        '    [TestMethod]',
        '    public void AChildPaysLessOnAWeekday() =>',
        '        Assert.AreEqual(600, TicketPricer.PriceCents(8, false, false, false));',
        '}',
      ),
    },
    {
      path: 'tests/hidden/HiddenTests.csproj',
      content: scaffoldedFile('tests/hidden/HiddenTests.csproj'),
    },
    {
      path: 'tests/grading.yml',
      content: sampleLines(
        'schemaVersion: 1',
        'profile: dotnet10-mstest',
        'limits:',
        '  timeoutSec: 60',
        '  memoryMb: 1024',
        'suites:',
        '  - id: prices',
        '    name: "Price table"',
        '    points: 70',
        '    scoring: proportional',
        '    select:',
        '      classes:',
        `        - ${PRICE_TABLE_CLASS}`,
        '',
        '  - id: rules',
        '    name: "Category rules"',
        '    points: 30',
        '    scoring: proportional',
        '    select:',
        '      classes:',
        `        - ${CATEGORY_RULES_CLASS}`,
      ),
    },
    {
      path: REFACTORING_SAMPLE_POLICY_PATH,
      content: sampleLines(
        'schema_version: 1',
        'type: REFACTORING',
        'behavior:',
        '  require_all_regression_tests_pass: true',
        'maintainability:',
        '  require_improvement: true',
        '  complexity:',
        '    min_improvement_pct: 25',
        '  style:',
        '    max_regression_pct: 0',
      ),
    },
    {
      path: 'tests/hidden/TicketPriceTableTests.cs',
      content: sampleLines(
        'using Microsoft.VisualStudio.TestTools.UnitTesting;',
        '',
        '[assembly: DoNotParallelize]',
        '',
        'namespace Exercise.Hidden;',
        '',
        '[TestClass]',
        'public sealed class TicketPriceTableTests',
        '{',
        '    [TestMethod]',
        '    public void ChildPrices()',
        '    {',
        '        Assert.AreEqual(600, TicketPricer.PriceCents(8, false, false, false));',
        '        Assert.AreEqual(500, TicketPricer.PriceCents(8, false, false, true));',
        '        Assert.AreEqual(700, TicketPricer.PriceCents(8, false, true, false));',
        '        Assert.AreEqual(600, TicketPricer.PriceCents(8, false, true, true));',
        '    }',
        '',
        '    [TestMethod]',
        '    public void SeniorPrices()',
        '    {',
        '        Assert.AreEqual(800, TicketPricer.PriceCents(70, false, false, false));',
        '        Assert.AreEqual(700, TicketPricer.PriceCents(70, false, false, true));',
        '        Assert.AreEqual(900, TicketPricer.PriceCents(70, false, true, false));',
        '        Assert.AreEqual(800, TicketPricer.PriceCents(70, false, true, true));',
        '    }',
        '',
        '    [TestMethod]',
        '    public void StudentPrices()',
        '    {',
        '        Assert.AreEqual(900, TicketPricer.PriceCents(20, true, false, false));',
        '        Assert.AreEqual(800, TicketPricer.PriceCents(20, true, false, true));',
        '        Assert.AreEqual(1100, TicketPricer.PriceCents(20, true, true, false));',
        '        Assert.AreEqual(1000, TicketPricer.PriceCents(20, true, true, true));',
        '    }',
        '',
        '    [TestMethod]',
        '    public void AdultPrices()',
        '    {',
        '        Assert.AreEqual(1200, TicketPricer.PriceCents(40, false, false, false));',
        '        Assert.AreEqual(1100, TicketPricer.PriceCents(40, false, false, true));',
        '        Assert.AreEqual(1400, TicketPricer.PriceCents(40, false, true, false));',
        '        Assert.AreEqual(1300, TicketPricer.PriceCents(40, false, true, true));',
        '    }',
        '}',
      ),
    },
    {
      path: 'tests/hidden/TicketCategoryRulesTests.cs',
      content: sampleLines(
        'using Microsoft.VisualStudio.TestTools.UnitTesting;',
        '',
        'namespace Exercise.Hidden;',
        '',
        '[TestClass]',
        'public sealed class TicketCategoryRulesTests',
        '{',
        '    [TestMethod]',
        '    public void TheChildCategoryEndsAtTwelve()',
        '    {',
        '        Assert.AreEqual(600, TicketPricer.PriceCents(11, false, false, false));',
        '        Assert.AreEqual(1200, TicketPricer.PriceCents(12, false, false, false));',
        '    }',
        '',
        '    [TestMethod]',
        '    public void TheSeniorCategoryStartsAtSixtyFive()',
        '    {',
        '        Assert.AreEqual(1200, TicketPricer.PriceCents(64, false, false, false));',
        '        Assert.AreEqual(800, TicketPricer.PriceCents(65, false, false, false));',
        '    }',
        '',
        '    [TestMethod]',
        '    public void AgeDecidesBeforeTheStudentFlag()',
        '    {',
        '        Assert.AreEqual(600, TicketPricer.PriceCents(10, true, false, false));',
        '        Assert.AreEqual(800, TicketPricer.PriceCents(70, true, false, false));',
        '    }',
        '',
        '    [TestMethod]',
        '    public void ANewbornIsAChild() =>',
        '        Assert.AreEqual(600, TicketPricer.PriceCents(0, false, false, false));',
        '',
        '    [TestMethod]',
        '    public void ANegativeAgeIsRejected() =>',
        '        Assert.ThrowsExactly<ArgumentException>(() => TicketPricer.PriceCents(-1, false, false, false));',
        '}',
      ),
    },
  ];
}

/**
 * Exercise files of the C# base template that the sample replaces or removes. Everything else in the draft
 * (`global.json`, `NuGet.Config`, the `packages.lock.json` files, `.gitignore`, `.vscode/`) is kept: the backend
 * requires those files for a C# template to be complete, and dropping them makes the save fail.
 */
const CSHARP_EXERCISE_PATHS: ReadonlySet<string> = new Set([
  'README.md',
  'src/Exercise/Exercise.csproj',
  'src/Exercise/Solution.cs',
  'visible/VisibleTests.csproj',
  'visible/AdditionTests.cs',
  'tests/hidden/HiddenTests.csproj',
  'tests/hidden/AdditionTests.cs',
  'tests/grading.yml',
  'tests/reference/Solution.cs',
  'reference/TicketPricer.cs',
]);

/**
 * Replaces the exercise of a C# draft with the refactoring sample and keeps the rest of the repository, so the
 * SDK pin, the NuGet configuration and the lock files the C# layout requires survive the load.
 *
 * @param draft files of the draft the sample is loaded into
 * @param readme assignment text for the student, already translated
 * @returns the whole new draft
 */
export function replaceCsharpExercise(
  draft: readonly WorkspaceFileDto[],
  readme: string,
): readonly WorkspaceFileDto[] {
  const sample = buildCsharpRefactoringSample(readme);
  const samplePaths = new Set(sample.map(file => file.path));
  const kept = draft.filter(
    file => !CSHARP_EXERCISE_PATHS.has(file.path) && !samplePaths.has(file.path),
  );
  return [...kept, ...sample];
}
