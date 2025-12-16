export class Wallet {
  id: string;
  currency: string;
  balance: number;
  createdAt: Date;
  updatedAt: Date;

  constructor(id: string, currency: string = 'USD') {
    this.id = id;
    this.currency = currency;
    this.balance = 0;
    this.createdAt = new Date();
    this.updatedAt = new Date();
  }
}
