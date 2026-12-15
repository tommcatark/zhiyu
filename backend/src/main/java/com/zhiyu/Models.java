package com.zhiyu;

import java.time.LocalDate;
import java.util.List;

final class Models {
    record Reading(int cat, int min, String title, String desc, String body, String tip) {}
    record Document(long id, int cat, int min, int score, String title, String desc, String body,
                    String url, String tip, boolean saved, String notes) {}
    record Material(String title, String body, String url, Integer cat) {}
    record Mark(Boolean saved) {}
    record Notes(String notes) {}
    record Task(long id, String title, Long doc, LocalDate date, int min, LocalDate completedOn) {}
    record Plan(String title, Long doc, LocalDate date, int min) {}
    record Completion(Boolean done) {}
    record Profile(String name, List<String> topics) {}
    record Review(long doc, String question, LocalDate due, int stage, LocalDate lastReviewed) {}
    record Rating(Boolean remembered) {}
    record Exchange(long id, String question, String text, Long ref, String source) {}
    record Workspace(Profile profile, List<Document> docs, List<Task> tasks, boolean aiEnabled,
                     List<Review> reviews, List<Exchange> history) {}
    record Question(String text) {}
    record Answer(String text, Long ref, String source) {}
}
