package com.rahul.lifeos.services;

import com.rahul.lifeos.models.Habit;
import com.rahul.lifeos.models.NotificationPref;
import com.rahul.lifeos.models.User;
import com.rahul.lifeos.repositories.HabitRepository;
import com.rahul.lifeos.repositories.NotificationPrefRepository;
import com.rahul.lifeos.repositories.UserRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.List;

/**
 * Fires the daily nudges. Runs every minute; a nudge fires once the current
 * time passes the user's chosen time and is guarded by lastXSent so it never
 * doubles. Times are server-local ("HH:mm").
 */
@Service
public class NudgeScheduler {

    private final NotificationPrefRepository prefs;
    private final PushService push;
    private final HabitRepository habits;
    private final UserRepository users;
    private final MonthlyCardService monthlyCard;

    public NudgeScheduler(NotificationPrefRepository prefs, PushService push,
                          HabitRepository habits, UserRepository users,
                          MonthlyCardService monthlyCard) {
        this.prefs = prefs;
        this.push = push;
        this.habits = habits;
        this.users = users;
        this.monthlyCard = monthlyCard;
    }

    private static boolean due(String hhmm, LocalTime now) {
        if (hhmm == null || hhmm.isBlank()) return false;
        try {
            return !now.isBefore(LocalTime.parse(hhmm, DateTimeFormatter.ofPattern("H:mm")));
        } catch (Exception e) { return false; }
    }

    @Scheduled(fixedRate = 60000)
    public void tick() {
        LocalTime now = LocalTime.now();
        LocalDate date = LocalDate.now();
        String today = date.toString();

        // ── Monthly Aura card — fires once on the 1st, from 09:00 ──
        if (date.getDayOfMonth() == 1 && !now.isBefore(LocalTime.of(9, 0))) {
            String thisMonth = today.substring(0, 7);                 // YYYY-MM
            String lastMonth = date.minusMonths(1).toString().substring(0, 7);
            for (NotificationPref p : prefs.findAllByMonthlyCardTrue()) {
                if (thisMonth.equals(p.getLastMonthlySent())) continue;
                try {
                    String pretty = date.minusMonths(1).getMonth().name();
                    pretty = pretty.charAt(0) + pretty.substring(1).toLowerCase();
                    push.sendToUser(p.getUsername(),
                            "Your " + pretty + " Aura card is ready ✦",
                            "See your month in one card — and share it.",
                            "/#/wrapped?m=" + lastMonth);
                    // Also email the card (if Resend is configured + user has an email).
                    monthlyCard.sendCardEmail(p.getUsername(), lastMonth);
                    p.setLastMonthlySent(thisMonth);
                    prefs.save(p);
                } catch (Exception e) {
                    System.err.println("Monthly card push failed for " + p.getUsername() + ": " + e.getMessage());
                }
            }
        }

        for (NotificationPref p : prefs.findAllByEnabledTrue()) {
            try {
                if (due(p.getMorningTime(), now) && !today.equals(p.getLastMorningSent())) {
                    push.sendToUser(p.getUsername(),
                            "Good morning ✦",
                            "Set today's intention — one line, who do you want to be today?",
                            "/#/dashboard");
                    p.setLastMorningSent(today);
                    prefs.save(p);
                }

                if (due(p.getEveningTime(), now) && !today.equals(p.getLastEveningSent())) {
                    push.sendToUser(p.getUsername(),
                            "Evening reflection",
                            "Did today become what you wanted? 10 seconds to answer.",
                            "/#/dashboard");
                    p.setLastEveningSent(today);
                    prefs.save(p);
                }

                if (due(p.getHabitTime(), now) && !today.equals(p.getLastHabitSent())) {
                    int open = openHabitsToday(p.getUsername());
                    if (open > 0) {
                        push.sendToUser(p.getUsername(),
                                open == 1 ? "1 habit still open" : open + " habits still open",
                                "Never miss twice. There's still time today.",
                                "/#/habits");
                    }
                    p.setLastHabitSent(today); // guard even when nothing was open
                    prefs.save(p);
                }
            } catch (Exception e) {
                System.err.println("Nudge tick failed for " + p.getUsername() + ": " + e.getMessage());
            }
        }
    }

    /** Habits not yet checked today (weeklyHistory is JS getDay()-indexed). */
    private int openHabitsToday(String username) {
        User user = users.findByUsername(username).orElse(null);
        if (user == null) return 0;
        int todayJs = LocalDate.now().getDayOfWeek().getValue() % 7;
        List<Habit> list = habits.findByUser(user);
        int open = 0;
        for (Habit h : list) {
            String hist = h.getWeeklyHistory() != null ? h.getWeeklyHistory() : "0000000";
            if (hist.length() > todayJs && hist.charAt(todayJs) == '0') open++;
        }
        return open;
    }
}
