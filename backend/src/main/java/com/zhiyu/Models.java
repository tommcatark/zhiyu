package com.zhiyu;

import java.time.LocalDate;
import java.util.List;

final class Models {
    record Reading(int cat, int min, String title, String desc, String body, String tip) {}
    record Document(long id, int cat, int min, int score, String title, String desc, String body,
                    String url, String tip, boolean saved, String notes) {
        Document update(boolean favorite, String note) {
            return new Document(id,cat,min,score,title,desc,body,url,tip,favorite,note);
        }
    }
    record Material(String title, String body, String url, Integer cat) {}
    record Mark(boolean saved) {}
    record Notes(String notes) {}
    record Task(long id, String title, Long doc, LocalDate date, int min, LocalDate completedOn) {}
    record Plan(String title, Long doc, LocalDate date, int min) {}
    record Completion(boolean done) {}
    record Profile(String name, List<String> topics) {}
    record Workspace(Profile profile, List<Document> docs, List<Task> tasks, boolean aiEnabled) {}
    record Question(String text) {}
    record Answer(String text, Long ref, String source) {}
}
