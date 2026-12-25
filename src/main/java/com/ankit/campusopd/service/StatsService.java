package com.ankit.campusopd.service;

import com.ankit.campusopd.dto.Dtos.*;
import com.ankit.campusopd.model.QueueToken;
import com.ankit.campusopd.repository.TokenRepository;
import org.springframework.stereotype.Service;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class StatsService {
    private final TokenRepository tokens;

    private volatile InsightsResponse cached;
    private volatile long cachedAt;

    public StatsService(TokenRepository tokens) {
        this.tokens = tokens;
    }

    private static final class Acc {
        int issued, waiting, completed, waitN, consN;
        double waitSum, consSum;
    }

    public InsightsResponse insights() {
        long now = System.currentTimeMillis();
        InsightsResponse c = cached;
        if (c != null && now - cachedAt < 10_000) return c;

        LocalDate today = LocalDate.now(OpdHours.IST);
        List<QueueToken> list = tokens.findByTokenDate(today);

        int[] hourly = new int[24];
        int waiting = 0, inProgress = 0, completed = 0, skipped = 0, cancelled = 0;
        double waitSum = 0, consSum = 0;
        int waitN = 0, consN = 0;
        Map<String, Acc> per = new LinkedHashMap<>();
        for (String d : TokenService.DEPT_ORDER) per.put(d, new Acc());

        for (QueueToken t : list) {
            Acc a = per.computeIfAbsent(t.getDepartment(), k -> new Acc());
            a.issued++;
            hourly[t.getIssuedAt().atZone(OpdHours.IST).getHour()]++;
            switch (t.getStatus()) {
                case WAITING -> { waiting++; a.waiting++; }
                case IN_PROGRESS -> inProgress++;
                case COMPLETED -> { completed++; a.completed++; }
                case SKIPPED -> skipped++;
                case CANCELLED -> cancelled++;
                default -> { }
            }
            if (t.getCalledAt() != null) {
                double w = Duration.between(t.getIssuedAt(), t.getCalledAt()).toSeconds() / 60.0;
                if (w >= 0) { waitSum += w; waitN++; a.waitSum += w; a.waitN++; }
                if (t.getCompletedAt() != null && t.getStatus() == com.ankit.campusopd.model.TokenStatus.COMPLETED) {
                    double m = Duration.between(t.getCalledAt(), t.getCompletedAt()).toSeconds() / 60.0;
                    if (m >= 0) { consSum += m; consN++; a.consSum += m; a.consN++; }
                }
            }
        }

        List<DeptInsight> depts = new ArrayList<>();
        for (Map.Entry<String, Acc> e : per.entrySet()) {
            Acc a = e.getValue();
            depts.add(new DeptInsight(e.getKey(), a.issued, a.waiting, a.completed,
                    avg(a.waitSum, a.waitN), avg(a.consSum, a.consN)));
        }

        int busiest = -1, best = 0;
        for (int h = 0; h < 24; h++) {
            if (hourly[h] > best) { best = hourly[h]; busiest = h; }
        }
        List<Integer> hourlyList = new ArrayList<>();
        for (int v : hourly) hourlyList.add(v);

        Map<LocalDate, Long> perDay = new HashMap<>();
        for (Object[] row : tokens.countPerDaySince(today.minusDays(6))) {
            perDay.put((LocalDate) row[0], ((Number) row[1]).longValue());
        }
        List<DayCount> week = new ArrayList<>();
        for (int i = 6; i >= 0; i--) {
            LocalDate d = today.minusDays(i);
            week.add(new DayCount(d.toString(), perDay.getOrDefault(d, 0L)));
        }

        InsightsResponse r = new InsightsResponse(list.size(), completed, waiting, inProgress, skipped, cancelled,
                avg(waitSum, waitN), avg(consSum, consN), busiest, hourlyList, depts, week);
        cached = r;
        cachedAt = now;
        return r;
    }

    public String reportCsv(int days) {
        int d = Math.max(1, Math.min(days, 90));
        LocalDate from = LocalDate.now(OpdHours.IST).minusDays(d - 1L);
        StringBuilder sb = new StringBuilder("date,department,status,count\r\n");
        for (Object[] row : tokens.reportRows(from)) {
            sb.append(row[0]).append(',')
              .append(row[1]).append(',')
              .append(String.valueOf(row[2]).toLowerCase(java.util.Locale.ROOT)).append(',')
              .append(((Number) row[3]).longValue()).append("\r\n");
        }
        return sb.toString();
    }

    private static Double avg(double sum, int n) {
        return n == 0 ? null : Math.round(sum / n * 10.0) / 10.0;
    }
}
