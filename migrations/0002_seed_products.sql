-- Initial catalogue. Prices are placeholders to be set by the owner before launch (KZT, minor units = tiyn).
INSERT OR IGNORE INTO products (id,name,kind,price_minor,currency,access_days,exam_attempts,courses,active,created_at) VALUES
 ('start-30','Старт · 30 дней','SUBSCRIPTION',1500000,'KZT',30,1,'["listening","reading","grammar","vocabulary"]',1,0),
 ('full-60','Полный · 60 дней','SUBSCRIPTION',3500000,'KZT',60,3,'["listening","reading","writing","speaking","grammar","vocabulary"]',1,0),
 ('mock-1','Пробный экзамен · 1 попытка','EXAM_PACK',500000,'KZT',14,1,'[]',1,0);
