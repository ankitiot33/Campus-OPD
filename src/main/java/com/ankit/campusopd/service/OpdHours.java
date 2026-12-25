package com.ankit.campusopd.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import java.time.DayOfWeek;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@Component
public class OpdHours {
    public static final ZoneId IST = ZoneId.of("Asia/Kolkata");

    private final boolean enforce;
    private final LocalTime open;
    private final LocalTime close;
    private final int avgMinutes;
    private final Set<DayOfWeek> days;

    public OpdHours(@Value("${app.opd.enforce-hours:false}") boolean enforce,
                    @Value("${app.opd.open-time:09:00}") String open,
                    @Value("${app.opd.close-time:17:00}") String close,
                    @Value("${app.opd.open-days:MON,TUE,WED,THU,FRI,SAT}") String openDays,
                    @Value("${app.opd.avg-minutes:6}") int avgMinutes) {
        this.enforce = enforce;
        this.open = LocalTime.parse(open.trim());
        this.close = LocalTime.parse(close.trim());
        this.avgMinutes = avgMinutes;
        Set<DayOfWeek> parsed = EnumSet.noneOf(DayOfWeek.class);
        for (String d : openDays.split(",")) {
            String key = d.trim().toUpperCase(Locale.ROOT);
            if (key.isEmpty()) continue;
            for (DayOfWeek dow : DayOfWeek.values()) {
                if (dow.name().startsWith(key.length() >= 3 ? key.substring(0, 3) : key)) parsed.add(dow);
            }
        }
        this.days = parsed.isEmpty() ? EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.SATURDAY) : parsed;
    }

    public boolean isEnforced() {
        return enforce;
    }

    public int avgMinutes() {
        return avgMinutes;
    }

    public boolean isOpenNow() {
        ZonedDateTime now = ZonedDateTime.now(IST);
        if (!days.contains(now.getDayOfWeek())) return false;
        LocalTime t = now.toLocalTime();
        return !t.isBefore(open) && t.isBefore(close);
    }

    public String opensAt() {
        return open.toString();
    }

    public String closesAt() {
        return close.toString();
    }

    public List<String> openDayCodes() {
        List<String> out = new ArrayList<>();
        for (DayOfWeek d : DayOfWeek.values()) {
            if (days.contains(d)) out.add(d.name().substring(0, 3));
        }
        return out;
    }

    public String describe() {
        return describeDays() + ", " + format(open) + " to " + format(close);
    }

    private String describeDays() {
        if (days.size() == 7) return "Every day";
        if (days.equals(EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.SATURDAY))) return "Mon to Sat";
        if (days.equals(EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.FRIDAY))) return "Mon to Fri";
        List<String> names = new ArrayList<>();
        for (DayOfWeek d : DayOfWeek.values()) {
            if (days.contains(d)) names.add(d.getDisplayName(TextStyle.SHORT, Locale.ENGLISH));
        }
        return String.join(", ", names);
    }

    private static String format(LocalTime t) {
        int h = t.getHour();
        String suffix = h >= 12 ? "PM" : "AM";
        int h12 = h % 12 == 0 ? 12 : h % 12;
        return h12 + (t.getMinute() == 0 ? "" : ":" + String.format("%02d", t.getMinute())) + " " + suffix;
    }
}
