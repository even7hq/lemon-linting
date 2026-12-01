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

function findStaticTemplateClasses(template) {
    const classes = new Set();
    const elements = [template];

    while (elements.length > 0) {
        const element = elements.pop();

        for (const attribute of element.startTag.attributes) {
            if (!attribute.directive && attribute.key.name === "class" && attribute.value) {
                for (const className of attribute.value.value.split(/\s+/)) {
                    classes.add(className);
                }
            }
        }

        elements.push(...element.children.filter((child) => child.type === "VElement"));
    }

    return classes;
}

function getUtilitiesForBlock(css, templateClasses) {
    const source = css.replace(/\/\*[\s\S]*?\*\//g, "").trim();
    const simpleRule = /\s*\.([_a-zA-Z][\w-]*)\s*\{([^{}]+)\}/y;
    const seenSelectors = new Set();
    const suggestions = [];

    while (simpleRule.lastIndex < source.length) {
        const rule = simpleRule.exec(source);
        if (!rule || !templateClasses.has(rule[1]) || seenSelectors.has(rule[1])) {
            return [];
        }

        seenSelectors.add(rule[1]);
        const properties = new Set();
        const utilities = [];
        const declarations = rule[2].trim().replace(/;$/, "").split(";");

        for (const declaration of declarations) {
            const normalized = declaration.trim().replace(/\s*:\s*/, ":");
            const property = normalized.split(":")[0];
            const utility = defaultUtilities.get(normalized);
            if (!utility || properties.has(property)) {
                return [];
            }

            properties.add(property);
            utilities.push(utility);
        }

        suggestions.push(`.${rule[1]} (${utilities.join(" ")})`);
    }

    return suggestions;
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
                const templateClasses = findStaticTemplateClasses(template);
                const styles = document.children.filter((child) => child.type === "VElement" && child.name === "style");

                for (const style of styles) {
                    const attributes = style.startTag.attributes;
                    const isScopedCss = attributes.some((attribute) => !attribute.directive && attribute.key.name === "scoped")
                        && attributes.every((attribute) => !attribute.directive
                            && (attribute.key.name === "scoped" || (attribute.key.name === "lang" && attribute.value?.value === "css")));

                    if (!isScopedCss || !style.endTag) {
                        continue;
                    }

                    // Report only complete replacements. Contextual selectors and custom values need CSS.
                    const css = sourceCode.text.slice(style.startTag.range[1], style.endTag.range[0]);
                    const suggestions = getUtilitiesForBlock(css, templateClasses);

                    if (suggestions.length > 0) {
                        context.report({
                            loc: style.startTag.loc,
                            messageId: "preferTailwind",
                            data: { utilities: suggestions.join(", ") }
                        });
                    }
                }
            }
        };
    }
};
