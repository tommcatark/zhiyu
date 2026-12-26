package com.zhiyu.chat;

import java.util.*;
import java.util.regex.Pattern;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

@Component
class Retriever {
    record Hit(long doc, String title, String kind, String excerpt, int score) {}
    private static final Pattern WORD = Pattern.compile("[a-z0-9]+|[\\p{IsHan}]+");
    private final JdbcTemplate db;
    Retriever(JdbcTemplate db) { this.db=db; }

    private Set<String> terms(String text) {
        var result=new LinkedHashSet<String>();
        var m=WORD.matcher(text.toLowerCase(Locale.ROOT));
        while(m.find() && result.size()<128) {
            var word=m.group();
            if(word.charAt(0)<128 || word.length()==1) result.add(word);
            else for(int i=1;i<word.length() && result.size()<128;i++) result.add(word.substring(i-1,i+1));
        }
        result.removeAll(List.of("是什么","如何","怎么","什么","哪些","一下","解释","这个","一下子","的是","为什","么是","可以","举例","呢","吗"));
        return result;
    }

    private int score(String text,Set<String> terms) {
        var lower=text.toLowerCase(Locale.ROOT);
        return terms.stream().filter(lower::contains).mapToInt(String::length).sum();
    }

    private void rank(List<Hit> hits,long id,String title,String kind,String text,Set<String> terms,Set<String> prior) {
        int base=score(title,terms)*3+score(title,prior);
        StringBuilder part=new StringBuilder();
        boolean code=false;
        for(String line:(text+"\n").split("\\R",-1)) {
            if(line.stripLeading().startsWith("~~~") || line.stripLeading().startsWith("\u0060\u0060\u0060")) code=!code;
            if(!part.isEmpty() && (part.length()+line.length()>1100 ||
                    (!code && (line.startsWith("#") || line.isBlank())))) {
                candidate(hits,id,title,kind,part.toString(),base,terms,prior);
                part.setLength(0);
            }
            part.append(line).append('\n');
        }
        candidate(hits,id,title,kind,part.toString(),base,terms,prior);
    }

    private void candidate(List<Hit> hits,long id,String title,String kind,String block,int base,Set<String> terms,Set<String> prior) {
        block=block.strip();
        for(int i=0;i<block.length();i+=1100) {
            String excerpt=block.substring(i,Math.min(i+1100,block.length()));
            int value=base+score(excerpt,terms)*4+score(excerpt,prior);
            if(value>0) hits.add(new Hit(id,title,kind,excerpt,value));
        }
    }

    List<Hit> search(Map<String,Object> session,String prompt,String previous,String selection) {
        String scope=session.get("scope").toString();
        if("GENERAL".equals(scope)) return List.of();
        var terms=terms(prompt);
        Set<String> prior=prompt.length()<18?terms(previous):Set.of();
        var hits=new ArrayList<Hit>();
        String where=switch(scope) {
            case "DOC" -> " where id=?";
            case "TOPIC" -> " where topic_id=?";
            default -> "";
        };
        Object filter=session.get("DOC".equals(scope)?"document_id":"topic_id");
        if(!where.isEmpty() && filter==null) throw new IllegalStateException("关联范围已删除，请重新选择");
        db.query("select id,title,body,notes from zhiyu.document"+where+" order by id desc",rs->{
            long id=rs.getLong(1);
            String title=rs.getString(2),body=rs.getString(3);
            if(!selection.isBlank() && scope.equals("DOC")) {
                String normalized=plain(selection);
                if(normalized.isEmpty() || !plain(body).contains(normalized))
                    throw new IllegalArgumentException("无法在正文中确认选段，请重新选取一段正文");
                hits.add(new Hit(id,title,"SELECTION",selection,Integer.MAX_VALUE));
            }
            rank(hits,id,title,"BODY",body,terms,prior);
            if(Boolean.TRUE.equals(session.get("include_notes"))) rank(hits,id,title,"NOTES",rs.getString(4),terms,prior);
        }, where.isEmpty()?new Object[0]:new Object[]{filter});
        hits.sort(Comparator.comparingInt(Hit::score).reversed());
        var seen=new HashSet<String>();
        var counts=new HashMap<Long,Integer>();
        return hits.stream().filter(h->seen.add(h.excerpt()))
            .filter(h->scope.equals("DOC") || counts.merge(h.doc(),1,Integer::sum)<=2).limit(5).toList();
    }
    private String plain(String s) {
        return s.replaceAll("[\\s*#_~|>\u0060=]+","");
    }
}
