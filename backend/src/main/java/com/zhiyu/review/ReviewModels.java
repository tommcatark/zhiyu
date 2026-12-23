package com.zhiyu.review;

import java.time.*;
import java.util.*;

public final class ReviewModels {
    public record Summary(UUID id, Long doc, String question, LocalDate due, int stage,
                          LocalDate lastReviewed, String status) {}
    public record Input(String question, String weakness, String answer, String excerpt, Long doc,
                 Integer topic, LocalDate due, Long version) {}
    public record Action(String action, Long version, LocalDate due, UUID requestId) {}
    public record Card(UUID id, Long doc, Integer topic, Integer cat, String question, String weakness,
                String answer, String excerpt, String sourceTitle, String status, int stage,
                LocalDate due, LocalDate lastReviewed, long version) {}
    public record Event(UUID id, UUID cardId, String question, String action, int beforeStage,
                 int afterStage, LocalDate beforeDue, LocalDate afterDue, OffsetDateTime at) {}
    public record Page<T>(List<T> items, long total, int page, int pages) {}
    public record Backup(List<Card> cards, List<Event> records) {}
}