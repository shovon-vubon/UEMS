package org.uems.agenda

import org.junit.Assert.*
import org.junit.Test

class OriginTest {
    @Test fun acceptsHttpsOrigin() {
        val origin = hostedOrigins.first()
        assertEquals(origin, secureOrigin("$origin/"))
        if (restrictWorkspace) assertTrue(runCatching { secureOrigin("https://other.example.invalid") }.isFailure)
    }
    @Test fun rejectsInsecureAndCredentialBearingOrigins() {
        for (input in listOf("http://example.invalid","https://user@example.invalid","https://example.invalid/path"))
            assertTrue(runCatching { secureOrigin(input) }.isFailure)
    }
}
