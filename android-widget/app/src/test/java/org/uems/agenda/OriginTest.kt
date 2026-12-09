package org.uems.agenda

import org.junit.Assert.*
import org.junit.Test

class OriginTest {
    @Test fun acceptsHttpsOrigin() { assertEquals("https://uems.example.invalid", secureOrigin("https://uems.example.invalid/")) }
    @Test fun rejectsInsecureAndCredentialBearingOrigins() {
        for (input in listOf("http://example.invalid","https://user@example.invalid","https://example.invalid/path"))
            assertTrue(runCatching { secureOrigin(input) }.isFailure)
    }
}
