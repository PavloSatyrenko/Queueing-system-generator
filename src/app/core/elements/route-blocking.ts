import { Transaction } from "../entities/transaction";

export type BlockingConditionMode =
    | "NONE"
    | "TARGET_FULL"
    | "QUEUE_COMPARE"
    | "CHANNEL_COMPARE"
    | "ENTITY_TYPE"
    | "EXPRESSION";

export type BlockingComparisonOperator = "<" | "<=" | "==" | "!=" | ">=" | ">";

export type AllRoutesBlockedPolicy = "DROP" | "BLOCK";

export interface InspectableSimulationElement {
    id: number;
    name: string;
    tcurr: number;
    state: number;
    blockedState?: number;
    channelsCount?: number;
    maxqueue?: number;
    waitingQueue?: Transaction[];
    upstreamQueues?: InspectableSimulationElement[];
    downstreamProcessors?: InspectableSimulationElement[];
    canAccept(transaction?: Transaction): boolean;
}

export interface RouteBlockingConfig {
    mode: BlockingConditionMode;
    targetElement?: InspectableSimulationElement | null;
    targetNodeId?: string;
    operator?: BlockingComparisonOperator;
    threshold?: number;
    useTargetMaxQueue?: boolean;
    expression?: string;
}

export interface ExpressionValidationResult {
    valid: boolean;
    errorMessage?: string;
}

type ExpressionTokenType = "NUMBER" | "STRING" | "IDENTIFIER" | "OPERATOR" | "LPAREN" | "RPAREN";

interface ExpressionToken {
    type: ExpressionTokenType;
    value: string;
}

interface ExpressionEvaluationContext {
    destinationElement: InspectableSimulationElement;
    currentTime: number;
    transaction?: Transaction;
    allElements: InspectableSimulationElement[];
}

class BlockingExpressionParser {
    private readonly tokens: ExpressionToken[];
    private readonly context: ExpressionEvaluationContext;
    private currentPosition: number = 0;

    public constructor(tokens: ExpressionToken[], context: ExpressionEvaluationContext) {
        this.tokens = tokens;
        this.context = context;
    }

    public parseExpression(): number {
        const resultValue: number = this.parseLogicalOr();

        if (this.currentPosition < this.tokens.length) {
            throw new Error(`Unexpected token "${this.tokens[this.currentPosition].value}"`);
        }

        return resultValue;
    }

    private peekToken(): ExpressionToken | null {
        if (this.currentPosition >= this.tokens.length) {
            return null;
        }

        return this.tokens[this.currentPosition];
    }

    private consumeToken(): ExpressionToken {
        const currentToken: ExpressionToken = this.tokens[this.currentPosition];
        this.currentPosition += 1;

        return currentToken;
    }

    private parseLogicalOr(): number {
        let leftValue: number = this.parseLogicalAnd();

        while (this.peekToken()?.type === "OPERATOR" && this.peekToken()?.value === "||") {
            this.consumeToken();
            const rightValue: number = this.parseLogicalAnd();
            leftValue = leftValue !== 0 || rightValue !== 0 ? 1 : 0;
        }

        return leftValue;
    }

    private parseLogicalAnd(): number {
        let leftValue: number = this.parseEquality();

        while (this.peekToken()?.type === "OPERATOR" && this.peekToken()?.value === "&&") {
            this.consumeToken();
            const rightValue: number = this.parseEquality();
            leftValue = leftValue !== 0 && rightValue !== 0 ? 1 : 0;
        }

        return leftValue;
    }

    private parseEquality(): number {
        let leftValue: number = this.parseComparison();

        while (
            this.peekToken()?.type === "OPERATOR" &&
            (this.peekToken()?.value === "==" || this.peekToken()?.value === "!=")
        ) {
            const operatorToken: ExpressionToken = this.consumeToken();
            const rightValue: number = this.parseComparison();

            if (operatorToken.value === "==") {
                leftValue = Math.abs(leftValue - rightValue) < 1e-9 || leftValue === rightValue ? 1 : 0;
            } else {
                leftValue = Math.abs(leftValue - rightValue) >= 1e-9 && leftValue !== rightValue ? 1 : 0;
            }
        }

        return leftValue;
    }

    private parseComparison(): number {
        let leftValue: number = this.parseAdditive();

        while (
            this.peekToken()?.type === "OPERATOR" &&
            (this.peekToken()?.value === "<" ||
                this.peekToken()?.value === "<=" ||
                this.peekToken()?.value === ">" ||
                this.peekToken()?.value === ">=")
        ) {
            const operatorToken: ExpressionToken = this.consumeToken();
            const rightValue: number = this.parseAdditive();

            if (operatorToken.value === "<") {
                leftValue = leftValue < rightValue ? 1 : 0;
            } else if (operatorToken.value === "<=") {
                leftValue = leftValue <= rightValue ? 1 : 0;
            } else if (operatorToken.value === ">") {
                leftValue = leftValue > rightValue ? 1 : 0;
            } else {
                leftValue = leftValue >= rightValue ? 1 : 0;
            }
        }

        return leftValue;
    }

    private parseAdditive(): number {
        let leftValue: number = this.parseMultiplicative();

        while (
            this.peekToken()?.type === "OPERATOR" &&
            (this.peekToken()?.value === "+" || this.peekToken()?.value === "-")
        ) {
            const operatorToken: ExpressionToken = this.consumeToken();
            const rightValue: number = this.parseMultiplicative();

            if (operatorToken.value === "+") {
                leftValue += rightValue;
            } else {
                leftValue -= rightValue;
            }
        }

        return leftValue;
    }

    private parseMultiplicative(): number {
        let leftValue: number = this.parseUnary();

        while (
            this.peekToken()?.type === "OPERATOR" &&
            (this.peekToken()?.value === "*" || this.peekToken()?.value === "/" || this.peekToken()?.value === "%")
        ) {
            const operatorToken: ExpressionToken = this.consumeToken();
            const rightValue: number = this.parseUnary();

            if (operatorToken.value === "*") {
                leftValue *= rightValue;
            } else if (operatorToken.value === "/") {
                leftValue = rightValue === 0 ? 0 : leftValue / rightValue;
            } else {
                leftValue = rightValue === 0 ? 0 : leftValue % rightValue;
            }
        }

        return leftValue;
    }

    private parseUnary(): number {
        const nextToken: ExpressionToken | null = this.peekToken();

        if (nextToken?.type === "OPERATOR" && nextToken.value === "!") {
            this.consumeToken();
            const operandValue: number = this.parseUnary();

            return operandValue === 0 ? 1 : 0;
        }

        if (nextToken?.type === "OPERATOR" && nextToken.value === "-") {
            this.consumeToken();
            const operandValue: number = this.parseUnary();

            return -operandValue;
        }

        return this.parsePrimary();
    }

    private parsePrimary(): number {
        const nextToken: ExpressionToken | null = this.peekToken();

        if (!nextToken) {
            throw new Error("Unexpected end of expression");
        }

        if (nextToken.type === "NUMBER") {
            this.consumeToken();
            const parsedNumber: number = Number(nextToken.value);

            if (!Number.isFinite(parsedNumber)) {
                throw new Error(`Invalid numeric literal "${nextToken.value}"`);
            }

            return parsedNumber;
        }

        if (nextToken.type === "LPAREN") {
            this.consumeToken();
            const innerValue: number = this.parseLogicalOr();

            if (this.peekToken()?.type !== "RPAREN") {
                throw new Error("Missing closing parenthesis");
            }

            this.consumeToken();

            return innerValue;
        }

        if (nextToken.type === "IDENTIFIER") {
            this.consumeToken();
            const identifierName: string = nextToken.value;

            if (this.peekToken()?.type === "LPAREN") {
                this.consumeToken();
                let argumentText: string | undefined = undefined;

                if (this.peekToken()?.type === "STRING" || this.peekToken()?.type === "IDENTIFIER") {
                    argumentText = this.consumeToken().value;
                } else if (this.peekToken()?.type === "NUMBER") {
                    argumentText = this.consumeToken().value;
                }

                if (this.peekToken()?.type !== "RPAREN") {
                    throw new Error(`Expected closing parenthesis for ${identifierName}()`);
                }

                this.consumeToken();

                return this.evaluateFunctionCall(identifierName, argumentText);
            }

            return this.evaluateVariable(identifierName);
        }

        throw new Error(`Unexpected token "${nextToken.value}"`);
    }

    private resolveElementByArgument(argumentText?: string): InspectableSimulationElement {
        if (!argumentText || argumentText.trim().length === 0) {
            return this.context.destinationElement;
        }

        const normalizedQuery: string = argumentText.trim().toLowerCase();
        const numericIdMatch: number = Number(normalizedQuery);

        for (const candidateElement of this.context.allElements) {
            if (candidateElement.name.trim().toLowerCase() === normalizedQuery) {
                return candidateElement;
            }

            if (Number.isFinite(numericIdMatch) && candidateElement.id === numericIdMatch) {
                return candidateElement;
            }
        }

        return this.context.destinationElement;
    }

    private evaluateFunctionCall(functionName: string, argumentText?: string): number {
        const targetElement: InspectableSimulationElement = this.resolveElementByArgument(argumentText);
        const normalizedFunction: string = functionName.toLowerCase();

        if (normalizedFunction === "q" || normalizedFunction === "l") {
            return RouteBlockingEvaluator.getQueueLength(targetElement);
        }

        if (normalizedFunction === "max" || normalizedFunction === "lmax") {
            return RouteBlockingEvaluator.getMaxQueueCapacity(targetElement);
        }

        if (normalizedFunction === "busy" || normalizedFunction === "k") {
            return RouteBlockingEvaluator.getBusyChannelsCount(targetElement);
        }

        if (normalizedFunction === "channels" || normalizedFunction === "m") {
            return RouteBlockingEvaluator.getTotalChannelsCount(targetElement);
        }

        if (normalizedFunction === "free") {
            return RouteBlockingEvaluator.getFreeChannelsCount(targetElement);
        }

        if (normalizedFunction === "blocked") {
            return RouteBlockingEvaluator.getBlockedChannelsCount(targetElement);
        }

        if (normalizedFunction === "full") {
            return targetElement.canAccept(this.context.transaction) ? 0 : 1;
        }

        throw new Error(`Unknown function "${functionName}"`);
    }

    private evaluateVariable(variableName: string): number {
        const normalizedVariable: string = variableName.toLowerCase();

        if (normalizedVariable === "t" || normalizedVariable === "tcurr") {
            return this.context.currentTime;
        }

        if (normalizedVariable === "typeid") {
            return this.context.transaction ? this.context.transaction.typeId : 1;
        }

        if (normalizedVariable === "priority") {
            return this.context.transaction ? this.context.transaction.priority : 0;
        }

        if (normalizedVariable === "q" || normalizedVariable === "l") {
            return RouteBlockingEvaluator.getQueueLength(this.context.destinationElement);
        }

        if (normalizedVariable === "max" || normalizedVariable === "lmax") {
            return RouteBlockingEvaluator.getMaxQueueCapacity(this.context.destinationElement);
        }

        if (normalizedVariable === "busy" || normalizedVariable === "k") {
            return RouteBlockingEvaluator.getBusyChannelsCount(this.context.destinationElement);
        }

        if (normalizedVariable === "channels" || normalizedVariable === "m") {
            return RouteBlockingEvaluator.getTotalChannelsCount(this.context.destinationElement);
        }

        if (normalizedVariable === "free") {
            return RouteBlockingEvaluator.getFreeChannelsCount(this.context.destinationElement);
        }

        if (normalizedVariable === "blocked") {
            return RouteBlockingEvaluator.getBlockedChannelsCount(this.context.destinationElement);
        }

        if (normalizedVariable === "infinity" || normalizedVariable === "inf") {
            return Infinity;
        }

        if (normalizedVariable === "true") {
            return 1;
        }

        if (normalizedVariable === "false") {
            return 0;
        }

        throw new Error(`Unknown variable "${variableName}"`);
    }
}

export class RouteBlockingEvaluator {
    public static getQueueLength(element: InspectableSimulationElement): number {
        if (Array.isArray(element.upstreamQueues) && element.upstreamQueues.length > 0) {
            let upstreamQueueLength: number = 0;

            for (const upstreamQueue of element.upstreamQueues) {
                if (Array.isArray(upstreamQueue.waitingQueue)) {
                    upstreamQueueLength += upstreamQueue.waitingQueue.length;
                }
            }

            return upstreamQueueLength;
        }

        if (Array.isArray(element.waitingQueue)) {
            return element.waitingQueue.length;
        }

        return 0;
    }

    public static getMaxQueueCapacity(element: InspectableSimulationElement): number {
        if (Array.isArray(element.upstreamQueues) && element.upstreamQueues.length > 0) {
            const pairedQueue: InspectableSimulationElement = element.upstreamQueues[0];

            if (typeof pairedQueue.maxqueue === "number") {
                return pairedQueue.maxqueue;
            }
        }

        if (typeof element.maxqueue === "number") {
            return element.maxqueue;
        }

        return Infinity;
    }

    private static resolveChannelElement(element: InspectableSimulationElement): InspectableSimulationElement {
        if (Array.isArray(element.downstreamProcessors) && element.downstreamProcessors.length > 0) {
            return element.downstreamProcessors[0];
        }

        return element;
    }

    public static getBusyChannelsCount(element: InspectableSimulationElement): number {
        const channelOwner: InspectableSimulationElement = RouteBlockingEvaluator.resolveChannelElement(element);

        return typeof channelOwner.state === "number" ? channelOwner.state : 0;
    }

    public static getTotalChannelsCount(element: InspectableSimulationElement): number {
        const channelOwner: InspectableSimulationElement = RouteBlockingEvaluator.resolveChannelElement(element);

        if (typeof channelOwner.channelsCount === "number") {
            return channelOwner.channelsCount;
        }

        return 1;
    }

    public static getBlockedChannelsCount(element: InspectableSimulationElement): number {
        const channelOwner: InspectableSimulationElement = RouteBlockingEvaluator.resolveChannelElement(element);

        return typeof channelOwner.blockedState === "number" ? channelOwner.blockedState : 0;
    }

    public static getFreeChannelsCount(element: InspectableSimulationElement): number {
        const totalChannels: number = RouteBlockingEvaluator.getTotalChannelsCount(element);
        const busyChannels: number = RouteBlockingEvaluator.getBusyChannelsCount(element);
        const blockedChannels: number = RouteBlockingEvaluator.getBlockedChannelsCount(element);

        return Math.max(0, totalChannels - busyChannels - blockedChannels);
    }

    public static compareNumericValues(
        leftValue: number,
        operator: BlockingComparisonOperator,
        rightValue: number,
    ): boolean {
        switch (operator) {
            case "<":
                return leftValue < rightValue;
            case "<=":
                return leftValue <= rightValue;
            case "==":
                return Math.abs(leftValue - rightValue) < 1e-9 || leftValue === rightValue;
            case "!=":
                return Math.abs(leftValue - rightValue) >= 1e-9 && leftValue !== rightValue;
            case ">=":
                return leftValue >= rightValue;
            case ">":
                return leftValue > rightValue;
            default:
                return false;
        }
    }

    public static isExplicitBlockingConfigured(blockingConfig?: RouteBlockingConfig): boolean {
        return Boolean(blockingConfig && blockingConfig.mode !== "NONE");
    }

    public static isRouteBlocked(
        blockingConfig: RouteBlockingConfig | undefined,
        destinationElement: InspectableSimulationElement,
        currentTime: number,
        transaction: Transaction | undefined,
        allElements: InspectableSimulationElement[],
    ): boolean {
        if (!blockingConfig || blockingConfig.mode === "NONE") {
            return false;
        }

        if (blockingConfig.mode === "TARGET_FULL") {
            return !destinationElement.canAccept(transaction);
        }

        if (blockingConfig.mode === "QUEUE_COMPARE") {
            const referenceElement: InspectableSimulationElement = blockingConfig.targetElement ?? destinationElement;
            const currentQueueLength: number = RouteBlockingEvaluator.getQueueLength(referenceElement);
            const targetThreshold: number = blockingConfig.useTargetMaxQueue
                ? RouteBlockingEvaluator.getMaxQueueCapacity(referenceElement)
                : Number(blockingConfig.threshold ?? 0);
            const comparisonOperator: BlockingComparisonOperator = blockingConfig.operator ?? "<";

            return RouteBlockingEvaluator.compareNumericValues(currentQueueLength, comparisonOperator, targetThreshold);
        }

        if (blockingConfig.mode === "CHANNEL_COMPARE") {
            const referenceElement: InspectableSimulationElement = blockingConfig.targetElement ?? destinationElement;
            const busyChannelsCount: number = RouteBlockingEvaluator.getBusyChannelsCount(referenceElement);
            const targetThreshold: number = blockingConfig.useTargetMaxQueue
                ? RouteBlockingEvaluator.getTotalChannelsCount(referenceElement)
                : Number(blockingConfig.threshold ?? 1);
            const comparisonOperator: BlockingComparisonOperator = blockingConfig.operator ?? ">=";

            return RouteBlockingEvaluator.compareNumericValues(busyChannelsCount, comparisonOperator, targetThreshold);
        }

        if (blockingConfig.mode === "ENTITY_TYPE") {
            const transactionTypeId: number = transaction ? transaction.typeId : 1;
            const targetTypeId: number = Number(blockingConfig.threshold ?? 1);
            const comparisonOperator: BlockingComparisonOperator = blockingConfig.operator ?? "!=";

            return RouteBlockingEvaluator.compareNumericValues(transactionTypeId, comparisonOperator, targetTypeId);
        }

        if (blockingConfig.mode === "EXPRESSION") {
            return RouteBlockingEvaluator.evaluateExpression(
                blockingConfig.expression ?? "",
                destinationElement,
                currentTime,
                transaction,
                allElements,
            );
        }

        return false;
    }

    public static validateExpression(expressionText: string): ExpressionValidationResult {
        const trimmedExpression: string = expressionText.trim();

        if (trimmedExpression.length === 0) {
            return {
                valid: false,
                errorMessage: "Введіть логічний вираз для умови B(S, t)",
            };
        }

        try {
            const tokens: ExpressionToken[] = RouteBlockingEvaluator.tokenizeExpression(trimmedExpression);
            const dummyElement: InspectableSimulationElement = {
                id: 0,
                name: "Target",
                tcurr: 0,
                state: 0,
                blockedState: 0,
                channelsCount: 1,
                maxqueue: 1,
                waitingQueue: [],
                canAccept: (): boolean => true,
            };
            const parser: BlockingExpressionParser = new BlockingExpressionParser(tokens, {
                destinationElement: dummyElement,
                currentTime: 0,
                transaction: undefined,
                allElements: [dummyElement],
            });

            parser.parseExpression();

            return { valid: true };
        } catch (validationError: unknown) {
            const messageText: string =
                validationError instanceof Error ? validationError.message : "Некоректний вираз";

            return {
                valid: false,
                errorMessage: messageText,
            };
        }
    }

    public static evaluateExpression(
        expressionText: string,
        destinationElement: InspectableSimulationElement,
        currentTime: number,
        transaction: Transaction | undefined,
        allElements: InspectableSimulationElement[],
    ): boolean {
        const trimmedExpression: string = expressionText.trim();

        if (trimmedExpression.length === 0) {
            return false;
        }

        try {
            const tokens: ExpressionToken[] = RouteBlockingEvaluator.tokenizeExpression(trimmedExpression);
            const parser: BlockingExpressionParser = new BlockingExpressionParser(tokens, {
                destinationElement,
                currentTime,
                transaction,
                allElements,
            });

            return parser.parseExpression() !== 0;
        } catch {
            return false;
        }
    }

    private static tokenizeExpression(expressionText: string): ExpressionToken[] {
        const tokens: ExpressionToken[] = [];
        let cursorIndex: number = 0;

        while (cursorIndex < expressionText.length) {
            const currentChar: string = expressionText[cursorIndex];

            if (currentChar === " " || currentChar === "\t" || currentChar === "\n" || currentChar === "\r") {
                cursorIndex += 1;
                continue;
            }

            if (currentChar === "(") {
                tokens.push({ type: "LPAREN", value: "(" });
                cursorIndex += 1;
                continue;
            }

            if (currentChar === ")") {
                tokens.push({ type: "RPAREN", value: ")" });
                cursorIndex += 1;
                continue;
            }

            // eslint-disable-next-line quotes
            if (currentChar === '"' || currentChar === "'") {
                const quoteCharacter: string = currentChar;
                cursorIndex += 1;
                let stringBuffer: string = "";

                while (cursorIndex < expressionText.length && expressionText[cursorIndex] !== quoteCharacter) {
                    stringBuffer += expressionText[cursorIndex];
                    cursorIndex += 1;
                }

                if (cursorIndex >= expressionText.length) {
                    throw new Error("Unterminated string literal");
                }

                cursorIndex += 1;
                tokens.push({ type: "STRING", value: stringBuffer });
                continue;
            }

            const twoCharSlice: string = expressionText.slice(cursorIndex, cursorIndex + 2);

            if (
                twoCharSlice === "&&" ||
                twoCharSlice === "||" ||
                twoCharSlice === "==" ||
                twoCharSlice === "!=" ||
                twoCharSlice === "<=" ||
                twoCharSlice === ">="
            ) {
                tokens.push({ type: "OPERATOR", value: twoCharSlice });
                cursorIndex += 2;
                continue;
            }

            if (
                currentChar === "<" ||
                currentChar === ">" ||
                currentChar === "!" ||
                currentChar === "+" ||
                currentChar === "-" ||
                currentChar === "*" ||
                currentChar === "/" ||
                currentChar === "%"
            ) {
                tokens.push({ type: "OPERATOR", value: currentChar });
                cursorIndex += 1;
                continue;
            }

            if ((currentChar >= "0" && currentChar <= "9") || currentChar === ".") {
                let numberBuffer: string = "";
                let decimalPointsCount: number = 0;

                while (
                    cursorIndex < expressionText.length &&
                    ((expressionText[cursorIndex] >= "0" && expressionText[cursorIndex] <= "9") ||
                        expressionText[cursorIndex] === ".")
                ) {
                    if (expressionText[cursorIndex] === ".") {
                        decimalPointsCount += 1;
                    }

                    numberBuffer += expressionText[cursorIndex];
                    cursorIndex += 1;
                }

                if (decimalPointsCount > 1 || numberBuffer === ".") {
                    throw new Error(`Invalid numeric literal "${numberBuffer}"`);
                }

                tokens.push({ type: "NUMBER", value: numberBuffer });
                continue;
            }

            if (RouteBlockingEvaluator.isIdentifierStartChar(currentChar)) {
                let identifierBuffer: string = "";

                while (
                    cursorIndex < expressionText.length &&
                    RouteBlockingEvaluator.isIdentifierPartChar(expressionText[cursorIndex])
                ) {
                    identifierBuffer += expressionText[cursorIndex];
                    cursorIndex += 1;
                }

                tokens.push({ type: "IDENTIFIER", value: identifierBuffer });
                continue;
            }

            throw new Error(`Invalid character "${currentChar}"`);
        }

        return tokens;
    }

    private static isIdentifierStartChar(character: string): boolean {
        return (
            (character >= "a" && character <= "z") ||
            (character >= "A" && character <= "Z") ||
            character === "_" ||
            (character >= "\u0400" && character <= "\u04FF")
        );
    }

    private static isIdentifierPartChar(character: string): boolean {
        return RouteBlockingEvaluator.isIdentifierStartChar(character) || (character >= "0" && character <= "9");
    }
}
