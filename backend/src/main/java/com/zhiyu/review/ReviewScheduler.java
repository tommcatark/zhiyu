package com.zhiyu.review;

import java.time.LocalDate;
import static com.zhiyu.review.ReviewModels.*;

final class ReviewScheduler {
    private static final int[] DAYS={1,2,4,7,14,30};
    record Next(String status,int stage,LocalDate due,boolean rating) {}

    static Next next(Card c,Action a,LocalDate today) {
        boolean active=c.status().equals("ACTIVE");
        if ("ARCHIVED".equals(c.status()) && !"RESTORE".equals(a.action()))
            throw new IllegalStateException("请先恢复已归档的知识点");
        return switch(a.action()){
            case "MISS","HINT","PASS" -> {
                if(!active || c.due().isAfter(today) || today.equals(c.lastReviewed()))
                    throw new IllegalStateException("未到评分日期或今天已评分，可继续自学");
                int stage=switch(a.action()){
                    case "MISS" -> 0;
                    case "HINT" -> c.stage();
                    default -> Math.min(DAYS.length-1,c.stage()+1);
                };
                yield new Next("ACTIVE",stage,today.plusDays(a.action().equals("PASS")?DAYS[c.stage()]:1),true);
            }
            case "RESCHEDULE" -> {
                if(!active || a.due()==null || a.due().isBefore(today)
                        || today.equals(c.lastReviewed()) && today.equals(a.due()))
                    throw new IllegalArgumentException("请选择有效的下次复习日期");
                yield new Next("ACTIVE",c.stage(),a.due(),false);
            }
            case "MASTER" -> {
                if(!active) throw new IllegalStateException("该知识点已掌握");
                yield new Next("MASTERED",c.stage(),c.due(),false);
            }
            case "ARCHIVE" -> new Next("ARCHIVED",c.stage(),c.due(),false);
            case "RESTART","RESTORE" -> {
                if(!(a.action().equals("RESTORE")?"ARCHIVED":"MASTERED").equals(c.status()))
                    throw new IllegalStateException("知识点状态已变化");
                yield new Next("ACTIVE",a.action().equals("RESTORE")?c.stage():0,
                    today.equals(c.lastReviewed())?today.plusDays(1):today,false);
            }
            default -> throw new IllegalArgumentException("无效复习操作");
        };
    }
}
