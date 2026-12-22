package com.zhiyu;

import java.time.LocalDate;
import java.util.List;

final class Models {
    static final int MAX_BODY_LENGTH = 35_000;

    record Document(long id, int cat, int min, int score, String title, String desc, String body,
                    String url, String tip, boolean saved, String notes, long noteVersion) {}
    record DocumentSummary(long id, int cat, int min, int score, String title, String desc, boolean saved) {}
    record DocumentPage(List<DocumentSummary> items, long total, int page, int size, int pages) {}
    record TopicStats(int cat, long count, long saved, long notes, long minutes) {}
    record Link(long id, String title) {}
    record Overview(Profile profile, List<Topic> topics, List<TopicStats> stats, List<Task> tasks,
                    List<Review> reviews, List<Exchange> history, List<Link> references,
                    List<Link> suggestions, boolean aiEnabled) {}
    record Material(String title, String body, String url, Integer cat) {}
    record Mark(Boolean saved) {}
    record Notes(String notes, Long noteVersion) {}
    record Task(long id, String title, Long doc, LocalDate date, int min, LocalDate completedOn,
                String content, String docTitle) {}
    record Plan(String title, Long doc, LocalDate date, int min, String content) {}
    record Completion(Boolean done) {}
    record Profile(String name, List<String> topics) {}
    record Topic(int id, String name, String color, String icon) {}
    record TopicInput(String name, String color, String icon) {}
    record Review(long doc, String question, LocalDate due, int stage, LocalDate lastReviewed) {}
    record Rating(Boolean remembered) {}
    record Exchange(long id, String question, String text, Long ref, String source) {}
    record Workspace(Profile profile, List<Document> docs, List<Task> tasks, boolean aiEnabled,
                     List<Review> reviews, List<Exchange> history, List<Topic> topics) {}
    record Question(String text) {}
    record Answer(String text, Long ref, String source) {}
}
