// Add this block as a new "help" key inside the "<feature>" object of BOTH
// src/assets/i18n/es.json and src/assets/i18n/en.json. Only these keys, nothing else.
// The person approves every text, in both languages. One to three steps per topic;
// step 1 is the definition.

// es.json  ->  "<feature>": { ..., "help": { ... } }
"help": {
  "<topicA>": {
    "title": "<Concept name>",
    "step1": "<Definition: X es / son ...>",
    "step2": "<What it does or where it comes from>",
    "step3": "<The key rule or the exception>"
  },
  "<topicB>": {
    "title": "<Concept name>",
    "step1": "<Definition>",
    "step2": "<What it does>"
  }
}

// en.json  ->  "<feature>": { ..., "help": { ... } }
"help": {
  "<topicA>": {
    "title": "<Concept name>",
    "step1": "<Definition: X is / are ...>",
    "step2": "<What it does or where it comes from>",
    "step3": "<The key rule or the exception>"
  },
  "<topicB>": {
    "title": "<Concept name>",
    "step1": "<Definition>",
    "step2": "<What it does>"
  }
}
