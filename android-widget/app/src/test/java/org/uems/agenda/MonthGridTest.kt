package org.uems.agenda

import androidx.compose.ui.unit.DpSize
import androidx.compose.ui.unit.dp
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth
import org.junit.Assert.*
import org.junit.Test

class MonthGridTest {
    @Test fun fourFiveAndSixWeekMonthsAlignSundayThroughSaturday() {
        for ((month, count) in listOf("2026-02" to 4, "2024-02" to 5, "2026-08" to 6)) {
            val value = YearMonth.parse(month)
            val weeks = monthWeeks(value)
            assertEquals(count, weeks.size)
            for (week in weeks) {
                assertEquals(7, week.size)
                assertEquals(DayOfWeek.SUNDAY, week.first().dayOfWeek)
                assertEquals(DayOfWeek.SATURDAY, week.last().dayOfWeek)
            }
            assertEquals((1..value.lengthOfMonth()).map(value::atDay),
                weeks.flatten().filter { YearMonth.from(it) == value })
        }
    }

    @Test fun fitsEventLabelsOnlyWhenBothDimensionsAllowThem() {
        assertEquals(0, MonthLayout.forSize(DpSize(320.dp, 155.dp)).textLines)
        assertEquals(0, MonthLayout.forSize(DpSize(160.dp, 400.dp)).textLines)
        assertEquals(1, MonthLayout.forSize(DpSize(250.dp, 240.dp)).textLines)
        assertEquals(2, MonthLayout.forSize(DpSize(320.dp, 400.dp)).textLines)
    }

    @Test fun adjacentDaysCrossYearBoundaries() {
        assertEquals(LocalDate.parse("2025-12-28"), monthWeeks(YearMonth.of(2026, 1)).first().first())
        assertEquals(LocalDate.parse("2027-01-02"), monthWeeks(YearMonth.of(2026, 12)).last().last())
    }
}
