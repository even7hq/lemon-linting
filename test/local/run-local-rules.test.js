/* eslint-disable no-console -- test runner output */
const assert = require("node:assert/strict");
const path = require("node:path");
const { RuleTester } = require("eslint");
const vueParser = require("vue-eslint-parser");
const tsParser = require("@typescript-eslint/parser");
const { shouldSuppressIndentReturnTypeClose } = require("../../custom/processors/FilterIndentReturnTypeClose.js");
const luaParser = require("../../parsers/lua-parser.js");
const noopParser = require("../../parsers/noop-parser");

/**
 * Runs a RuleTester suite and prefixes failures with the rule name.
 *
 * @param {string} name Rule label.
 * @param {() => void} run RuleTester.run callback.
 * @throws {Error} When the rule test fails.
 */
function runRule(name, run) {
    try {
        run();
        console.log(`PASS ${name}`);
    } catch (err) {
        console.error(`FAIL ${name}`);
        throw err;
    }
}

const rules = {
    "no-em-dash": require("../../custom/no-em-dash.js"),
    "no-reexport-stub": require("../../custom/no-reexport-stub.js"),
    "no-unsafe-type-assertion": require("../../custom/no-unsafe-type-assertion.js"),
    "no-reflect-typing": require("../../custom/no-reflect-typing.js"),
    "no-catch-any": require("../../custom/no-catch-any.js"),
    "no-empty-catch": require("../../custom/no-empty-catch.js"),
    "vue-no-style-block": require("../../custom/vue-no-style-block.js"),
    "no-form-data-consumer": require("../../custom/no-form-data-consumer.js"),
    "no-sql-placeholder-fk": require("../../custom/no-sql-placeholder-fk.js"),
    "pt-br-accents": require("../../custom/pt-br-accents.js"),
    "no-await-import": require("../../custom/no-await-import.js"),
    "remove-unused-vars": require("../../custom/remove-unused-vars.js"),
    "require-jsdoc-block-indent": require("../../custom/require-jsdoc-block-indent.js"),
    "lua/consistent-doc-prefix": require("../../custom/lua/consistent-doc-prefix.js"),
    "lua/require-jsdoc": require("../../custom/lua/require-jsdoc.js"),
    "no-inline-object-literal": require("../../custom/no-inline-object-literal.js"),
    "max-lines": require("../../custom/max-lines.js"),
    "require-jsdoc-param-returns": require("../../custom/require-jsdoc-param-returns.js"),
    "require-jsdoc-on-upper-case-const": require("../../custom/require-jsdoc-on-upper-case-const.js"),
    "no-inline-type-import": require("../../custom/no-inline-type-import.js")
};

const tsRuleTester = new RuleTester({
    languageOptions: {
        parser: tsParser,
        parserOptions: {
            ecmaVersion: 2021,
            sourceType: "module"
        }
    }
});

const vueRuleTester = new RuleTester({
    languageOptions: {
        parser: vueParser,
        parserOptions: {
            parser: tsParser,
            ecmaVersion: 2021,
            sourceType: "module"
        }
    }
});

const jsRuleTester = new RuleTester({
    languageOptions: {
        ecmaVersion: 2021,
        sourceType: "module"
    }
});

const sqlRuleTester = new RuleTester({
    languageOptions: {
        parser: noopParser
    }
});

const luaRuleTester = new RuleTester({
    languageOptions: {
        parser: luaParser
    }
});

runRule("no-unsafe-type-assertion", () => {
    tsRuleTester.run("no-unsafe-type-assertion", rules["no-unsafe-type-assertion"], {
        valid: ["const x: number = 1;"],
        invalid: [
            {
                code: "const x = v as any;",
                errors: [{ message: /as any/ }]
            },
            {
                code: "const x = v as unknown as Foo;",
                errors: [{ message: /as unknown/ }]
            }
        ]
    });
});

runRule("require-jsdoc-block-indent", () => {
    tsRuleTester.run("require-jsdoc-block-indent", rules["require-jsdoc-block-indent"], {
        valid: [
            "/** Summary. */",
            `
            /**
             * Summary.
             *
             * @param command Raw remote command.
             * @returns Whether it matches.
             */
            function f(command: string) {}
            `
        ],

        invalid: [
            {
                code: `
                /**
                 * Detects find actions that change files.
                 *
 * @param command Raw remote command.
 * @returns Whether \`-delete\` or \`-exec\` is present.
                 */
                function hasFindMutation(command: string) {}
                `,

                output: `
                /**
                 * Detects find actions that change files.
                 *
                 * @param command Raw remote command.
                 * @returns Whether \`-delete\` or \`-exec\` is present.
                 */
                function hasFindMutation(command: string) {}
                `,

                errors: [{ message: /JSDoc lines must use the same/ }]
            }
        ]
    });
});

runRule("no-reflect-typing", () => {
    tsRuleTester.run("no-reflect-typing", rules["no-reflect-typing"], {
        valid: [
            "const x: number = 1;",
            "Reflect.apply(fn, null, []);",
            "Reflect.construct(Date, []);"
        ],

        invalid: [
            {
                code: "const code = Reflect.get(err, \"code\");",
                output: "const code = err.code;",
                errors: [{ message: /Reflect\.get/ }]
            },
            {
                code: "Reflect.set(target, \"key\", value);",
                output: "target.key = value;",
                errors: [{ message: /Reflect\.set/ }]
            }
        ]
    });
});

runRule("require-jsdoc-on-upper-case-const", () => {
    tsRuleTester.run("require-jsdoc-on-upper-case-const", rules["require-jsdoc-on-upper-case-const"], {
        valid: [
            `/**
             * Tabs.
             */
            const CATALOG_TABS = [];`
        ],

        invalid: [
            {
                code: "const CHANNEL_FILTERS = [];",
                errors: [{ message: /must have a JSDoc comment/ }]
            }
        ]
    });
});

runRule("no-inline-type-import", () => {
    tsRuleTester.run("no-inline-type-import", rules["no-inline-type-import"], {
        valid: [
            `import type * as RedisModule from "@/core/helpers/Redis";
            const { ensureRedisClient } = require("@/core/helpers/Redis") as typeof RedisModule;`
        ],

        invalid: [
            {
                code: `const { ensureRedisClient } = require("@/core/helpers/Redis") as typeof import("@/core/helpers/Redis");`,

                output: `import type * as core_helpers_RedisModule from "@/core/helpers/Redis";
const { ensureRedisClient } = require("@/core/helpers/Redis") as typeof core_helpers_RedisModule;`,

                errors: [{ message: /Avoid inline/ }]
            },
            {
                code: `const { a } = require("@/a") as typeof import("@/a");
const { b } = require("@/b") as typeof import("@/b");`,

                output: `import type * as aModule from "@/a";
import type * as bModule from "@/b";
const { a } = require("@/a") as typeof aModule;
const { b } = require("@/b") as typeof bModule;`,

                errors: [
                    { message: /Avoid inline/ },
                    { message: /Avoid inline/ }
                ]
            }
        ]
    });
});

runRule("no-catch-any", () => {
    tsRuleTester.run("no-catch-any", rules["no-catch-any"], {
        valid: ["try {} catch (err) {}"],
        invalid: [{
            code: "try {} catch (err: any) {}",
            errors: [{ message: /catch \(err: any\)/ }]
        }]
    });
});

runRule("pt-br-accents", () => {
    tsRuleTester.run("pt-br-accents", rules["pt-br-accents"], {
        valid: ["const s = \"não encontrado\";"],
        invalid: [{
            // eslint-disable-next-line local/pt-br-accents -- fixture: intentionally missing accents
            code: "const s = \"nao encontrado\";",
            errors: [{ message: /accent/ }]
        }]
    });
});

runRule("no-reexport-stub", () => {
    tsRuleTester.run("no-reexport-stub", rules["no-reexport-stub"], {
        valid: [{
            code: "export { Foo } from \"./Foo\";",
            filename: path.join(__dirname, "../../index.ts")
        }],

        invalid: [{
            code: "export { Foo } from \"./Foo\";",
            filename: path.join(__dirname, "../../shim.ts"),
            errors: [{ message: /Re-export-only/ }]
        }]
    });
});

runRule("no-empty-catch", () => {
    tsRuleTester.run("no-empty-catch", rules["no-empty-catch"], {
        valid: ["try { x(); } catch (err) { console.debug(err); }"],
        invalid: [{
            code: "try { x(); } catch (err) {}",
            errors: [{ message: /Empty catch/ }]
        }]
    });
});

runRule("no-em-dash", () => {
    tsRuleTester.run("no-em-dash", rules["no-em-dash"], {
        valid: ["const s = \"ok\";"],
        invalid: [{
            code: "const s = \"a\u2014b\";",
            output: "const s = \"a-b\";",
            errors: [{ message: /Em dash/ }]
        }]
    });
});

runRule("no-await-import", () => {
    tsRuleTester.run("no-await-import", rules["no-await-import"], {
        valid: [
            "import x from \"./x\";",
            `class Tenant {
                // @lazy
                @HasMany(() => require("./TenantDomain").TenantDomain)
                declare domainEntries: unknown[];
            }`,
            `class Tenant {
                // @lazy
                @HasMany(() => require("./TenantDomain").TenantDomain)
                declare first: unknown[];

                @HasMany(() => require("./TenantFile").TenantFile)
                declare second: unknown[];
            }`
        ],

        invalid: [{
            code: "async function f() { await import(\"./x\"); }",
            errors: [{ message: /await import/ }]
        },
        {
            code: `class Tenant {
                @HasMany(() => require("./TenantDomain").TenantDomain)
                declare domainEntries: unknown[];
            }`,

            errors: [{ message: /require\(\)/ }]
        }]
    });
});

runRule("vue-no-style-block", () => {
    const template = "<template><div class=\"panel\" /></template>";
    const withScopedStyle = (css, component = template) => `${component}<style scoped>${css}</style>`;

    vueRuleTester.run("vue-no-style-block", rules["vue-no-style-block"], {
        valid: [
            { code: template, filename: "component.vue" },
            { code: withScopedStyle(""), filename: "component.vue" },
            { code: withScopedStyle(".panel { color: var(--brand); }"), filename: "component.vue" },
            { code: withScopedStyle(".panel { display: grid; width: 37px; }"), filename: "component.vue" },
            { code: withScopedStyle(".panel:hover { display: block; }"), filename: "component.vue" },
            { code: withScopedStyle(".unknown { display: block; }"), filename: "component.vue" },
            { code: withScopedStyle("@media print { .panel { display: none; } }"), filename: "component.vue" },
            { code: withScopedStyle(".panel { display: -webkit-box; display: flex; }"), filename: "component.vue" },
            { code: withScopedStyle(".panel { display: grid; } .panel { display: flex; }"), filename: "component.vue" },
            {
                code: withScopedStyle(".panel { display: flex; }", "<template><div class=\"panel hidden\" /></template>"),
                filename: "component.vue"
            },
            {
                code: withScopedStyle(".panel { margin: 0; }", "<template><div class=\"panel mt-4\" /></template>"),
                filename: "component.vue"
            },
            {
                code: withScopedStyle(".panel { padding: 0; }", "<template><div class=\"panel px-4\" /></template>"),
                filename: "component.vue"
            },
            {
                code: withScopedStyle(".flex { display: grid; }", "<template><div class=\"flex\" /></template>"),
                filename: "component.vue"
            },
            {
                code: withScopedStyle(".panel { display: flex; }", "<template><div class=\"panel md:hidden\" /></template>"),
                filename: "component.vue"
            },
            {
                code: withScopedStyle(
                    ".panel { display: grid; } .layout { display: flex; }",
                    "<template><div class=\"panel layout\" /></template>"
                ),

                filename: "component.vue"
            },
            {
                code: withScopedStyle(
                    ".panel { display: flex; }",
                    "<template><div class=\"panel\" :class=\"{ hidden: collapsed }\" /></template>"
                ),

                filename: "component.vue"
            },
            {
                code: `${withScopedStyle(".panel { display: flex; }")}<style scoped>.panel { display: grid; }</style>`,
                filename: "component.vue"
            },
            { code: `${template}<style>.panel { display: flex; }</style>`, filename: "component.vue" },
            { code: `${template}<style scoped src="./panel.css"></style>`, filename: "component.vue" }
        ],

        invalid: [
            {
                code: withScopedStyle(".panel { display: flex; justify-content: center; }"),
                filename: "component.vue",
                errors: [{ messageId: "preferTailwind", data: { utilities: ".panel (flex justify-center)" } }]
            },
            {
                code: withScopedStyle("/* container */ .panel { text-align: center }"),
                filename: "component.vue",
                errors: [{ messageId: "preferTailwind", data: { utilities: ".panel (text-center)" } }]
            },
            {
                code: withScopedStyle(".panel { display: flex; }", "<template><div class=\"panel text-center\" /></template>"),
                filename: "component.vue",
                errors: [{ messageId: "preferTailwind", data: { utilities: ".panel (flex)" } }]
            },
            {
                code: withScopedStyle(".flex { display: flex; }", "<template><div class=\"flex\" /></template>"),
                filename: "component.vue",
                errors: [{ messageId: "preferTailwind", data: { utilities: ".flex (flex)" } }]
            },
            {
                code: withScopedStyle(
                    ".panel { display: flex; }",
                    "<template><div class=\"panel flex bg-white text-sm px-4 py-2\" /></template>"
                ),

                filename: "component.vue",
                errors: [{ messageId: "preferTailwind", data: { utilities: ".panel (flex)" } }]
            },
            {
                code: withScopedStyle(
                    ".panel { display: grid; } .layout { display: flex; }",
                    "<template><div class=\"panel\" /><div class=\"layout\" /></template>"
                ),

                filename: "component.vue",
                errors: [{ messageId: "preferTailwind", data: { utilities: ".panel (grid), .layout (flex)" } }]
            }
        ]
    });
});

runRule("no-form-data-consumer", () => {
    jsRuleTester.run("no-form-data-consumer", rules["no-form-data-consumer"], {
        valid: ["const x = useFormContext;"],
        invalid: [{
            code: "const x = FormDataConsumer;",
            errors: [{ message: /FormDataConsumer/ }]
        }]
    });
});

runRule("no-sql-placeholder-fk", () => {
    sqlRuleTester.run("no-sql-placeholder-fk", rules["no-sql-placeholder-fk"], {
        valid: [{
            code: "UPDATE t SET matrixId = 42;",
            filename: "fixture.sql"
        }],

        invalid: [{
            code: "UPDATE t SET matrixId = 1;",
            filename: "fixture.sql",
            errors: [{ message: /\*Id = 1/ }]
        }]
    });
});

runRule("remove-unused-vars exported enum", () => {
    tsRuleTester.run("remove-unused-vars", rules["remove-unused-vars"], {
        valid: [
            `export enum SulcrediNotificationType {
                PIX_CHARGE = "PIX_CHARGE",
                PIX_TRANSFER = "PIX_TRANSFER"
            }

            class Gateway {
                private determineNotificationType(): SulcrediNotificationType | null {
                    return SulcrediNotificationType.PIX_CHARGE;
                }

                private handle(notificationType: SulcrediNotificationType) {
                    if (notificationType === SulcrediNotificationType.PIX_CHARGE) {
                        return;
                    }
                }
            }`,
            `export enum UnusedPublicEnum {
                A = "a"
            }`
        ],

        invalid: [
            {
                code: `enum UnusedEnum {
                    A = "a"
                }`,

                output: "",
                errors: [{ message: /enum 'UnusedEnum' is declared but never used/ }]
            }
        ]
    });
});

runRule("require-jsdoc-param-returns", () => {
    tsRuleTester.run("require-jsdoc-param-returns", rules["require-jsdoc-param-returns"], {
        valid: [
            `
            /**
             * Builds a catalog field key with person. prefix.
             *
             * @param leafKey Path under the person object
             * @returns Catalog field key with person. prefix
             */
            function catalogKey(leafKey: string): string {
                return leafKey;
            }
            `,
            `
            class AlertKind {
                /**
                 * @inheritdoc
                 */
                public buildDataDetails(data: Record<string, unknown> | null): string[] {
                    return [];
                }
            }
            `
        ],

        invalid: [
            {
                code: `
                /**
                 * @param leafKey Path under the person object
                 * @returns Catalog field key
                 */
                function catalogKey(leafKey: string): string {
                    return leafKey;
                }
                `,

                errors: [{ message: /summary sentence before block tags/ }]
            }
        ]
    });
});

runRule("max-lines", () => {
    tsRuleTester.run("max-lines", rules["max-lines"], {
        valid: [
            {
                code: [
                    "// header",
                    "",
                    "/**",
                    " * Block doc",
                    " */",
                    "",
                    "const only = 1;"
                ].join("\n"),

                options: [{ max: 3 }],
                filename: "Sample.ts"
            }
        ],

        invalid: [
            {
                code: "const a = 1;\nconst b = 2;\nconst c = 3;\nconst d = 4;",
                options: [{ max: 3 }],
                filename: "TooLong.ts",
                errors: [{ message: /blank lines and comments are not counted/ }]
            }
        ]
    });
});

runRule("no-inline-object-literal", () => {
    tsRuleTester.run("no-inline-object-literal", rules["no-inline-object-literal"], {
        valid: [
            "const empty = {};",
            "const pair = { name, tel };",
            "const one = { id };",
            "fn({ a, b });",
            `function withYargs(y: { positional: (n: string, o: object) => unknown }) {
                return y.positional("deployId", { type: "string", describe: "Deploy ID" });
            }`,
            `export default {
                components: { BaseInput, FormInputWrapper, ValidationError },
                inheritAttrs: false,
                props: { label: { type: String } }
            };`,
            `const routes = {
                "POST /foo": "does something",
                "GET /bar": "does something else"
            };`,
            `Model.findOne({ where: { tenantId: id, cpf } });`,
            `throw new TreatedError("CODE", "msg", { statusCode: 400 });`,
            `export const Dto = Type.Object({
                user: Type.Object({
                    id: Type.Number({ title: "ID", summary: "User id.", example: 1 })
                })
            });`,
            `const hook = createAuthHook({
                http: axios,
                url: "/user/sign-in",
                getAuthUser: () => null,
                async onSessionStart(data) {
                    UserState.id = data.user.id;
                }
            });`,
            "return { name: this.name, online: false };",
            "return { winnersCount: 0 };",
            `await auth.saveSession({
                token: sessionData.token,
                expiresIn: sessionData.expiresIn ?? 0,
                skipCheck: sessionData.skipCheck === true
            });`,
            `return {
                id: UserState.id,
                name: UserState.name ?? "",
                email: UserState.email ?? ""
            };`,
            `observer.observe(document.body, {
                childList: true,
                subtree: true
            });`,
            `export const UserState = {
                id: null,
                session: {
                    token: null,
                    expiresIn: null
                }
            };`,
            `const input = {
                name,
                sku,
                category,
                priceReais,
                stock,
                productUrl,
                imageUrl
            };`
        ],

        invalid: [
            {
                code: "const triple = { a, b, c };",
                errors: [{ message: /Single-line shorthand object literals with more than/ }]
            },
            {
                code: "return { name, online, id };",
                errors: [{ message: /Single-line shorthand object literals with more than/ }]
            }
        ]
    });
});

runRule("lua/require-jsdoc", () => {
    luaRuleTester.run("lua/require-jsdoc", rules["lua/require-jsdoc"], {
        valid: [
            `--- Inserts rows in batches.
--- @param rows table Array of decoded row tables.
--- @returns number, number Inserted and deferred counts.
function insert_in_batches(self, rows)
    return 0, 0
end`
        ],

        invalid: [
            {
                code: `--- Does work.
--- @returns number Result.
function work(value)
    return value
end`,

                errors: [{ message: /Missing @param tag for parameter "value"/ }]
            }
        ]
    });
});

runRule("lua/consistent-doc-prefix", () => {
    luaRuleTester.run("lua/consistent-doc-prefix", rules["lua/consistent-doc-prefix"], {
        valid: [
            `--- Summary.
--- @param x number Description
function foo(x) end`,
            `-- File header, not a TSDoc block.
function bar() end`
        ],

        invalid: [
            {
                code: `--- Returns something.
---
-- @param ip string Client IP
function allowed(ip) end`,

                output: `--- Returns something.
---
--- @param ip string Client IP
function allowed(ip) end`,

                errors: [{ message: /TSDoc comment lines must use/ }]
            }
        ]
    });
});

assert.equal(
    shouldSuppressIndentReturnTypeClose(
        {
            ruleId: "indent",
            messageId: "wrongIndentation",
            message: "Expected indentation of 8 spaces but found 4."
        },
        "    } {"
    ),
    true
);

assert.equal(
    shouldSuppressIndentReturnTypeClose(
        {
            ruleId: "indent",
            messageId: "wrongIndentation",
            message: "Expected indentation of 8 spaces but found 4."
        },
        "    } | false {"
    ),
    false
);

console.log("local eslint rule tests passed");
