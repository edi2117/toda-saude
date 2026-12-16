alter table usuario rename column keycloak_id to conta_id;
alter table usuario rename constraint usuario_keycloak_id_key to usuario_conta_id_key;
