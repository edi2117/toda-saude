drop table if exists tentativa_senha;
drop table if exists pedido_senha;
delete from schema_migracao where nome = '011_pedido_senha.sql';
