const defaultUtilities = new Map([
    ["display:block", "block"],
    ["display:inline", "inline"],
    ["display:inline-block", "inline-block"],
    ["display:flex", "flex"],
    ["display:inline-flex", "inline-flex"],
    ["display:grid", "grid"],
    ["display:inline-grid", "inline-grid"],
    ["display:none", "hidden"],
    ["flex-direction:row", "flex-row"],
    ["flex-direction:column", "flex-col"],
    ["flex-wrap:wrap", "flex-wrap"],
    ["flex-wrap:nowrap", "flex-nowrap"],
    ["align-items:flex-start", "items-start"],
    ["align-items:center", "items-center"],
    ["align-items:flex-end", "items-end"],
    ["align-items:stretch", "items-stretch"],
    ["justify-content:flex-start", "justify-start"],
    ["justify-content:center", "justify-center"],
    ["justify-content:flex-end", "justify-end"],
    ["justify-content:space-between", "justify-between"],
    ["justify-content:space-around", "justify-around"],
    ["justify-content:space-evenly", "justify-evenly"],
    ["position:relative", "relative"],
    ["position:absolute", "absolute"],
    ["position:fixed", "fixed"],
    ["position:sticky", "sticky"],
    ["overflow:hidden", "overflow-hidden"],
    ["overflow:auto", "overflow-auto"],
    ["overflow:visible", "overflow-visible"],
    ["text-align:left", "text-left"],
    ["text-align:center", "text-center"],
    ["text-align:right", "text-right"],
    ["text-align:justify", "text-justify"],
    ["text-transform:uppercase", "uppercase"],
    ["text-transform:lowercase", "lowercase"],
    ["text-transform:capitalize", "capitalize"],
    ["white-space:nowrap", "whitespace-nowrap"],
    ["width:100%", "w-full"],
    ["height:100%", "h-full"],
    ["margin:0", "m-0"],
    ["padding:0", "p-0"]
]);

const propertyByUtility = new Map(
    [...defaultUtilities].map(([declaration, utility]) => [utility, declaration.split(":")[0]])
);

const defaultSpacing = new Set(
    "px 0 0.5 1 1.5 2 2.5 3 3.5 4 5 6 7 8 9 10 11 12 14 16 20 24 28 32 36 40 44 48 52 56 60 64 72 80 96".split(" ")
);

function getUtilityProperty(className) {
    const property = propertyByUtility.get(className);
    if (property) {
        return property;
    }

    const spacing = /^(-?)([mp])[xytrblse]?-(.+)$/.exec(className);
    if (spacing) {
        const [, negative, group, value] = spacing;
        if (group === "m" && (defaultSpacing.has(value) || (!negative && value === "auto"))) {
            return "margin";
        }

        if (group === "p" && !negative && defaultSpacing.has(value)) {
            return "padding";
        }
    }

    if (/^bg-(inherit|current|transparent|black|white)$/.test(className)) {
        return "background-color";
    }

    if (/^text-(xs|sm|base|lg|xl|[2-9]xl)$/.test(className)) {
        return "font-size";
    }

    return null;
}

function getTemplateClassLists(template) {
    const lists = [];
    const elements = [template];

    while (elements.length > 0) {
        const element = elements.pop();

        for (const attribute of element.startTag.attributes) {
            if (attribute.directive && attribute.key.name.name === "bind") {
                const argument = attribute.key.argument;
                if (argument?.type !== "VIdentifier" || argument.name === "class") {
                    return null;
                }
            }

            if (!attribute.directive && attribute.key.name === "class" && attribute.value) {
                const classes = attribute.value.value.match(/\S+/g);
                if (classes) {
                    lists.push([...new Set(classes)]);
                }
            }
        }

        elements.push(...element.children.filter((child) => child.type === "VElement"));
    }

    return lists;
}

function hasComparableCascade(classList, rules) {
    const movedUtilities = new Map();

    for (const className of classList) {
        const declarations = rules.get(className);
        if (!declarations) {
            continue;
        }

        for (const [property, utility] of declarations) {
            if (movedUtilities.has(property)) {
                return false;
            }

            movedUtilities.set(property, utility);
        }
    }

    for (const className of classList) {
        const existingProperty = getUtilityProperty(className);
        // Variants and custom classes can affect the cascade in ways the rule cannot infer.
        if (!existingProperty && !rules.has(className)) {
            return false;
        }

        const suggestedUtility = movedUtilities.get(existingProperty);
        if (suggestedUtility && suggestedUtility !== className) {
            return false;
        }
    }

    return true;
}

function getUtilitiesForBlock(css, classLists) {
    const source = css.replace(/\/\*[\s\S]*?\*\//g, " ").trim();
    const simpleRule = /\s*\.([_a-zA-Z][\w-]*)\s*\{([^{}]+)\}/y;
    const templateClasses = new Set(classLists.flat());
    const rules = new Map();

    while (simpleRule.lastIndex < source.length) {
        const rule = simpleRule.exec(source);
        if (!rule || !templateClasses.has(rule[1]) || rules.has(rule[1])) {
            return [];
        }

        const declarations = new Map();
        for (const declaration of rule[2].trim().replace(/;$/, "").split(";")) {
            const normalized = declaration.trim().replace(/\s*:\s*/, ":");
            const property = normalized.split(":")[0];
            const utility = defaultUtilities.get(normalized);
            if (!utility || declarations.has(property)) {
                return [];
            }

            declarations.set(property, utility);
        }

        rules.set(rule[1], declarations);
    }

    for (const classList of classLists) {
        if (classList.some((className) => rules.has(className)) && !hasComparableCascade(classList, rules)) {
            return [];
        }
    }

    return [...rules].map(([selector, declarations]) => `.${selector} (${[...declarations.values()].join(" ")})`);
}

/**
 * @type {import("eslint").Rule.RuleModule}
 */
module.exports = {
    meta: {
        type: "suggestion",
        docs: {
            description: "Prefer inline Tailwind utilities when a scoped style block uses only default equivalents",
            category: "Best Practices",
            recommended: true
        },

        schema: [],
        messages: {
            preferTailwind: "Prefer default Tailwind classes in the template when they replace this style block: {{ utilities }}."
        }
    },

    create(context) {
        const { sourceCode } = context;
        const document = sourceCode.parserServices.getDocumentFragment?.();
        const template = sourceCode.ast.templateBody;
        if (!document || !template) {
            return {};
        }

        return {
            Program() {
                const styles = document.children.filter((child) => child.type === "VElement" && child.name === "style");
                if (styles.length !== 1) {
                    return;
                }

                const [style] = styles;
                const attributes = style.startTag.attributes;
                const isScopedCss = attributes.some((attribute) => !attribute.directive && attribute.key.name === "scoped")
                    && attributes.every((attribute) => !attribute.directive
                        && (attribute.key.name === "scoped" || (attribute.key.name === "lang" && attribute.value?.value === "css")));
                if (!isScopedCss || !style.endTag) {
                    return;
                }

                const classLists = getTemplateClassLists(template);
                if (!classLists) {
                    return;
                }

                // Report only complete replacements. Contextual selectors and custom values need CSS.
                const css = sourceCode.text.slice(style.startTag.range[1], style.endTag.range[0]);
                const suggestions = getUtilitiesForBlock(css, classLists);

                if (suggestions.length > 0) {
                    context.report({
                        loc: style.startTag.loc,
                        messageId: "preferTailwind",
                        data: { utilities: suggestions.join(", ") }
                    });
                }
            }
        };
    }
};
