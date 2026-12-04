// @ts-check
import eslint from "@eslint/js";
import tseslint from "typescript-eslint";
import angulareslint from "angular-eslint";

export default tseslint.config(
    {
        files: ["src/**/*.ts"],
        extends: [
            eslint.configs.recommended,
            ...tseslint.configs.recommended,
            ...tseslint.configs.stylistic,
            ...angulareslint.configs.tsRecommended,
        ],
        processor: angulareslint.processInlineTemplates,
        rules: {
            "@angular-eslint/component-selector": [
                "error",
                {
                    type: "element",
                    prefix: ["app", "ui"],
                    style: "kebab-case",
                },
            ],
            "@angular-eslint/no-output-native": "off",
            "@typescript-eslint/no-inferrable-types": "off",
            "@angular-eslint/no-output-on-prefix": "off",
            "@typescript-eslint/consistent-type-definitions": "off",
            eqeqeq: ["error", "always"],
            quotes: ["error", "double"],
            "@angular-eslint/component-class-suffix": "off"
        },
    },
    {
        files: ["src/**/*.html"],
        extends: [...angulareslint.configs.templateRecommended],
        rules: {},
    }
);