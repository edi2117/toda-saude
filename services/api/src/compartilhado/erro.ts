export class ErroHttp extends Error {
  readonly status: number;

  constructor(status: number, mensagem: string) {
    super(mensagem);
    this.status = status;
  }
}

export class RejeicaoUsername extends Error {
  constructor() {
    super("A troca de username foi recusada.");
    this.name = "RejeicaoUsername";
  }
}
