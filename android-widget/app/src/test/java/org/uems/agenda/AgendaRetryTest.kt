package org.uems.agenda

import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Test

class AgendaRetryTest {
    @Test fun expiredPairingDoesNotRetry() = runBlocking {
        var attempts = 0
        val result = retryAgenda<Int>({ it >= 500 }) { attempts++; 401 }
        assertEquals(401, result)
        assertEquals(1, attempts)
    }

    @Test fun temporaryFailureRetriesOnce() = runBlocking {
        var attempts = 0
        val result = retryAgenda<Int>({ it >= 500 }) {
            if (++attempts == 1) 503 else 200
        }
        assertEquals(200, result)
        assertEquals(2, attempts)
    }

    @Test fun persistentFailureStopsAfterSecondAttempt() = runBlocking {
        var attempts = 0
        val result = retryAgenda<Int>({ it >= 500 }) { attempts++; 503 }
        assertEquals(503, result)
        assertEquals(2, attempts)
    }
}
