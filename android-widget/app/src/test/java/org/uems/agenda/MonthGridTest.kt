package org.uems.agenda

import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import java.time.ZoneId
import java.time.LocalDate
import org.junit.Assert.*
import org.junit.Test

class AgendaTest {
    @Test fun overlapsBothDaysWithoutDuplicates() {
        val zone = ZoneId.of("America/New_York")
        val day = LocalDate.parse("2026-03-08")
        val start = day.atStartOfDay(zone).toInstant()
        val tomorrow = day.plusDays(1).atStartOfDay(zone).toInstant()
        val third = day.plusDays(2).atStartOfDay(zone).toInstant()
        val event = Appointment("a","Overnight",start.minusSeconds(30),tomorrow.plusSeconds(5),false,true,"")
        val list = listOf(event,event,event.copy(id="b",start=third,end=third.plusSeconds(60)),
            event.copy(id="c",start=start,end=tomorrow,allDay=true))
        assertEquals(listOf("a","c"), forDay(list,day,zone).map { it.id })
        assertEquals(listOf("a"), forDay(list,day.plusDays(1),zone).map { it.id })
    }

    @Test fun fitsEventLabelsOnlyWhenBothDimensionsAllowThem() {
        assertEquals(0, AgendaLayout.forSize(DpSize(320.dp, 155.dp)).textLines)
        assertEquals(0, AgendaLayout.forSize(DpSize(160.dp, 400.dp)).textLines)
        assertEquals(1, AgendaLayout.forSize(DpSize(250.dp, 240.dp)).textLines)
        assertEquals(2, AgendaLayout.forSize(DpSize(320.dp, 400.dp)).textLines)
    }

    @Test fun yearBoundaryAndOrdering() {
        val day = LocalDate.parse("2026-12-31")
        val zone = ZoneId.of("Asia/Dhaka")
        val start = day.atStartOfDay(zone).toInstant()
        val list = (8 downTo 1).map { Appointment(it.toString(),"Review",start.plusSeconds(it.toLong()),start.plusSeconds(3600),false,false,"") }
        assertEquals((1..8).map { it.toString() }, forDay(list,day,zone).map { it.id })
        assertTrue(forDay(list,day.plusDays(1),zone).isEmpty())
    }
}
