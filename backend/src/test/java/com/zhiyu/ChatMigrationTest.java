package com.zhiyu;

import static org.junit.jupiter.api.Assertions.*;
import java.util.UUID;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

class ChatMigrationTest {
    @Test void convertsEveryLegacyExchangeWithoutDependingOnOverviewLimit() {
        var ds=new DriverManagerDataSource("jdbc:h2:mem:"+UUID.randomUUID()+
                ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1","sa","");
        var config=Flyway.configure().dataSource(ds).schemas("zhiyu").defaultSchema("zhiyu");
        config.target("6").load().migrate();
        var db=new JdbcTemplate(ds);
        db.update("""
            insert into zhiyu.document(topic_id,title,title_key,summary,body,advice,minutes,score)
            values(1,'示例','demo','','正文','',1,60)
            """);
        for(int i=0;i<101;i++) db.update("""
            insert into zhiyu.conversation(question,answer,source,document_id)
            values(?,?,?,(select id from zhiyu.document where title_key='demo'))
            ""","问题"+i,"解答"+i,"资料摘录");
        db.update("insert into zhiyu.conversation(question,answer,source) values('独立问题','回答','知识库检索')");
        config.target("7").load().migrate();
        assertEquals(102,db.queryForObject("select count(*) from zhiyu.conversation",Integer.class));
        assertEquals(204,db.queryForObject("select count(*) from zhiyu.chat_message",Integer.class));
        assertEquals(102,db.queryForObject("""
            select count(*) from zhiyu.conversation c join zhiyu.chat_session s on c.id=s.legacy_id
            join zhiyu.chat_message q on q.session_id=s.id and q.content=c.question
            join zhiyu.chat_message a on a.question_id=q.id and a.content=c.answer
            where a.source=c.source and a.created_at=c.asked_at
            """,Integer.class));
        db.update("delete from zhiyu.document where title_key='demo'");
        assertEquals(101,db.queryForObject("select count(*) from zhiyu.chat_citation where document_id is null and title='示例'",Integer.class));
    }
}
