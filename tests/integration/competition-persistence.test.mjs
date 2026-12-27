import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createClient } from '@supabase/supabase-js'

function getLocalConnection() {
    let connection
    try {
        connection = JSON.parse(process.env.SUPABASE_TEST_CONNECTION ?? '')
    } catch {
        throw new Error('Expected local Supabase connection settings')
    }

    assert.ok(typeof connection?.url === 'string' && URL.canParse(connection.url),
        'Expected a local Supabase API URL')
    const url = new URL(connection.url)
    assert.ok(
        ['http:', 'https:'].includes(url.protocol)
        && ['127.0.0.1', '[::1]'].includes(url.hostname)
        && !url.username && !url.password && url.href === `${url.origin}/`,
        'Supabase integration requires a loopback API origin',
    )
    assert.ok(typeof connection.key === 'string' && /^sb_publishable_[\w-]+$/.test(connection.key),
        'Expected a Supabase publishable key')

    return { url: url.origin, key: connection.key }
}

test('a public client can create and independently read a competition', { timeout: 30_000 }, async ({ signal }) => {
    const { url, key } = getLocalConnection()
    const supabase = createClient(url, key, {
        auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
        global: {
            fetch: (input, init) => fetch(input, { ...init, redirect: 'error', signal }),
        },
    })
    const name = `Integration competition ${randomUUID()}`

    const created = await supabase.from('competitions')
        .insert({ name, status: 'setup' })
        .select('id')
        .single()

    assert.ok(!created.error, `Competition insert failed (HTTP ${created.status})`)
    assert.ok(created.data?.id, 'Expected a database-generated competition ID')

    const persisted = await supabase.from('competitions')
        .select('id, name, status, config')
        .eq('id', created.data.id)
        .single()

    assert.ok(!persisted.error, `Competition read failed (HTTP ${persisted.status})`)
    assert.deepEqual(persisted.data, { id: created.data.id, name, status: 'setup', config: {} })
})
