type Operation = 'select' | 'insert' | 'update'
type OrderOptions = { ascending?: boolean }

type QueryResponse = {
    data: unknown
    error: { message: string } | null
}

type QueuedResponse = {
    table: string
    operation: Operation
    response: QueryResponse
}

export type QueryCall = {
    table: string
    operation: Operation
    filters: [column: string, value: unknown][]
    inFilters?: [column: string, values: readonly unknown[]][]
    orders: [column: string, options?: OrderOptions][]
    columns?: string
    payload?: unknown
    limit?: number
    single?: true
}

type Draft = Omit<QueryCall, 'operation'> & { operation?: Operation }

export function respond(table: string, operation: Operation, data: unknown = null): QueuedResponse {
    return { table, operation, response: { data, error: null } }
}

export function fail(table: string, operation: Operation, message: string): QueuedResponse {
    return { table, operation, response: { data: null, error: { message } } }
}

class QueuedQuery implements PromiseLike<QueryResponse> {
    constructor(
        private readonly draft: Draft,
        private readonly execute: (draft: Draft) => QueryResponse,
    ) {}

    select(columns = '*') {
        this.draft.operation ??= 'select'
        this.draft.columns = columns
        return this
    }

    insert(payload: unknown) {
        this.draft.operation = 'insert'
        this.draft.payload = payload
        return this
    }

    update(payload: unknown) {
        this.draft.operation = 'update'
        this.draft.payload = payload
        return this
    }

    eq(column: string, value: unknown) {
        this.draft.filters.push([column, value])
        return this
    }

    in(column: string, values: readonly unknown[]) {
        this.draft.inFilters ??= []
        this.draft.inFilters.push([column, values])
        return this
    }

    order(column: string, options?: OrderOptions) {
        this.draft.orders.push(options === undefined ? [column] : [column, options])
        return this
    }

    limit(count: number) {
        this.draft.limit = count
        return this
    }

    single() {
        this.draft.single = true
        return this
    }

    then<Fulfilled = QueryResponse, Rejected = never>(
        onfulfilled?: ((response: QueryResponse) => Fulfilled | PromiseLike<Fulfilled>) | null,
        onrejected?: ((reason: unknown) => Rejected | PromiseLike<Rejected>) | null,
    ): Promise<Fulfilled | Rejected> {
        return Promise.resolve().then(() => this.execute(this.draft)).then(onfulfilled, onrejected)
    }
}

export function createSupabaseDouble() {
    const queued: QueuedResponse[] = []
    const calls: QueryCall[] = []
    const unfinished = new Set<Draft>()
    const violations: string[] = []

    function unexpected(message: string): never {
        violations.push(message)
        throw new Error(message)
    }

    function execute(draft: Draft): QueryResponse {
        const { operation, table } = draft
        if (!unfinished.delete(draft)) return unexpected(`Query already awaited: ${table}`)
        if (!operation) return unexpected(`No operation specified for ${table}`)

        calls.push(structuredClone({ ...draft, operation }))
        const expected = queued[0]
        if (expected?.table !== table || expected.operation !== operation) {
            const next = expected ? `${expected.operation} ${expected.table}` : 'no further queries'
            return unexpected(`Unexpected ${operation} ${table}; expected ${next}`)
        }

        queued.shift()
        return structuredClone(expected.response)
    }

    return {
        client: {
            from(table: string) {
                const draft: Draft = { table, filters: [], orders: [] }
                unfinished.add(draft)
                return new QueuedQuery(draft, execute)
            },
        },
        calls,
        queue(...steps: QueuedResponse[]) {
            queued.push(...steps)
        },
        assertExhausted() {
            const pending = queued.map(({ operation, table }) => `${operation} ${table}`)
            const unawaited = [...unfinished].map(({ operation, table }) => `${operation ?? 'from'} ${table}`)
            const errors = [...violations]
            if (pending.length) errors.push(`Unconsumed queries: ${pending.join(', ')}`)
            if (unawaited.length) errors.push(`Unawaited queries: ${unawaited.join(', ')}`)
            if (errors.length) throw new Error(errors.join('\n'))
        },
    }
}
