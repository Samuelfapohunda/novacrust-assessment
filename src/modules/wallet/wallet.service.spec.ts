import { Test, TestingModule } from '@nestjs/testing';
import { WalletService } from './wallet.service';
import {
    WalletNotFoundException,
    InsufficientBalanceException,
    DuplicateTransactionException,
    SameWalletTransferException,
} from '../../commons/exceptions/wallet.exceptions';
import { TransactionType } from '../../models/transaction.model';

describe('WalletService', () => {
    let service: WalletService;

    beforeEach(async () => {
        const module: TestingModule = await Test.createTestingModule({
            providers: [WalletService],
        }).compile();

        service = module.get<WalletService>(WalletService);
    });

    it('should be defined', () => {
        expect(service).toBeDefined();
    });

    describe('createWallet', () => {
        it('should create a wallet with default USD currency', () => {
            const wallet = service.createWallet({ currency: 'USD' });

            expect(wallet).toBeDefined();
            expect(wallet.id).toBeDefined();
            expect(wallet.currency).toBe('USD');
            expect(wallet.balance).toBe(0);
            expect(wallet.createdAt).toBeInstanceOf(Date);
            expect(wallet.updatedAt).toBeInstanceOf(Date);
        });

        it('should create a wallet with specified currency', () => {
            const wallet = service.createWallet({ currency: 'USD' });

            expect(wallet.currency).toBe('USD');
        });
    });

    describe('fundWallet', () => {
        it('should fund a wallet successfully', () => {
            const wallet = service.createWallet({ currency: 'USD' });
            const fundedWallet = service.fundWallet(wallet.id, { amount: 100 });

            expect(fundedWallet.balance).toBe(100);
            expect(fundedWallet.updatedAt).toBeInstanceOf(Date);
        });

        it('should add multiple funds to the same wallet', () => {
            const wallet = service.createWallet({ currency: 'USD' });
            service.fundWallet(wallet.id, { amount: 100 });
            const fundedWallet = service.fundWallet(wallet.id, { amount: 50 });

            expect(fundedWallet.balance).toBe(150);
        });

        it('should throw WalletNotFoundException for non-existent wallet', () => {
            expect(() => {
                service.fundWallet('non-existent-id', { amount: 100 });
            }).toThrow(WalletNotFoundException);
        });

        it('should handle idempotency - reject duplicate idempotency key', () => {
            const wallet = service.createWallet({ currency: 'USD' });
            service.fundWallet(wallet.id, { amount: 100, idempotencyKey: 'key-1' });

            expect(() => {
                service.fundWallet(wallet.id, { amount: 100, idempotencyKey: 'key-1' });
            }).toThrow(DuplicateTransactionException);
        });

        it('should allow funding without idempotency key', () => {
            const wallet = service.createWallet({ currency: 'USD' });
            service.fundWallet(wallet.id, { amount: 100 });
            const fundedWallet = service.fundWallet(wallet.id, { amount: 50 });

            expect(fundedWallet.balance).toBe(150);
        });
    });

    describe('transfer', () => {
        it('should transfer funds between wallets successfully', () => {
            const wallet1 = service.createWallet({ currency: 'USD' });
            const wallet2 = service.createWallet({ currency: 'USD' });

            service.fundWallet(wallet1.id, { amount: 200 });

            const result = service.transfer({
                fromWalletId: wallet1.id,
                toWalletId: wallet2.id,
                amount: 100,
            });

            expect(result.fromWallet.balance).toBe(100);
            expect(result.toWallet.balance).toBe(100);
        });

        it('should throw InsufficientBalanceException when balance is insufficient', () => {
            const wallet1 = service.createWallet({ currency: 'USD' });
            const wallet2 = service.createWallet({ currency: 'USD' });

            service.fundWallet(wallet1.id, { amount: 50 });

            expect(() => {
                service.transfer({
                    fromWalletId: wallet1.id,
                    toWalletId: wallet2.id,
                    amount: 100,
                });
            }).toThrow(InsufficientBalanceException);
        });

        it('should throw WalletNotFoundException if sender does not exist', () => {
            const wallet2 = service.createWallet({ currency: 'USD' });

            expect(() => {
                service.transfer({
                    fromWalletId: 'non-existent-id',
                    toWalletId: wallet2.id,
                    amount: 100,
                });
            }).toThrow(WalletNotFoundException);
        });

        it('should throw WalletNotFoundException if receiver does not exist', () => {
            const wallet1 = service.createWallet({ currency: 'USD' });
            service.fundWallet(wallet1.id, { amount: 200 });

            expect(() => {
                service.transfer({
                    fromWalletId: wallet1.id,
                    toWalletId: 'non-existent-id',
                    amount: 100,
                });
            }).toThrow(WalletNotFoundException);
        });

        it('should throw SameWalletTransferException when transferring to same wallet', () => {
            const wallet = service.createWallet({ currency: 'USD' });
            service.fundWallet(wallet.id, { amount: 200 });

            expect(() => {
                service.transfer({
                    fromWalletId: wallet.id,
                    toWalletId: wallet.id,
                    amount: 100,
                });
            }).toThrow(SameWalletTransferException);
        });

        it('should handle idempotency - reject duplicate transfer', () => {
            const wallet1 = service.createWallet({ currency: 'USD' });
            const wallet2 = service.createWallet({ currency: 'USD' });

            service.fundWallet(wallet1.id, { amount: 200 });

            service.transfer({
                fromWalletId: wallet1.id,
                toWalletId: wallet2.id,
                amount: 100,
                idempotencyKey: 'transfer-key-1',
            });

            expect(() => {
                service.transfer({
                    fromWalletId: wallet1.id,
                    toWalletId: wallet2.id,
                    amount: 100,
                    idempotencyKey: 'transfer-key-1',
                });
            }).toThrow(DuplicateTransactionException);
        });

        it('should create both TRANSFER_OUT and TRANSFER_IN transactions', () => {
            const wallet1 = service.createWallet({ currency: 'USD' });
            const wallet2 = service.createWallet({ currency: 'USD' });

            service.fundWallet(wallet1.id, { amount: 200 });

            service.transfer({
                fromWalletId: wallet1.id,
                toWalletId: wallet2.id,
                amount: 100,
            });

            const wallet1Details = service.getWallet(wallet1.id);
            const wallet2Details = service.getWallet(wallet2.id);

            const transferOut = wallet1Details.transactions.find(
                (t) => t.type === TransactionType.TRANSFER_OUT,
            );
            const transferIn = wallet2Details.transactions.find(
                (t) => t.type === TransactionType.TRANSFER_IN,
            );

            expect(transferOut).toBeDefined();
            expect(transferOut?.amount).toBe(100);
            expect(transferOut?.relatedWalletId).toBe(wallet2.id);

            expect(transferIn).toBeDefined();
            expect(transferIn?.amount).toBe(100);
            expect(transferIn?.relatedWalletId).toBe(wallet1.id);
        });
    });

    describe('getWallet', () => {
        it('should retrieve wallet with transaction history', () => {
            const wallet = service.createWallet({ currency: 'USD' });
            service.fundWallet(wallet.id, { amount: 100 });

            const result = service.getWallet(wallet.id);

            expect(result.wallet).toBeDefined();
            expect(result.wallet.balance).toBe(100);
            expect(result.transactions).toHaveLength(1);
            expect(result.transactions[0].type).toBe(TransactionType.FUND);
            expect(result.transactions[0].amount).toBe(100);
        });

        it('should throw WalletNotFoundException for non-existent wallet', () => {
            expect(() => {
                service.getWallet('non-existent-id');
            }).toThrow(WalletNotFoundException);
        });

        it('should show complete transaction history', () => {
            const wallet1 = service.createWallet({ currency: 'USD' });
            const wallet2 = service.createWallet({ currency: 'USD' });

            service.fundWallet(wallet1.id, { amount: 200 });
            service.fundWallet(wallet1.id, { amount: 50 });
            service.transfer({
                fromWalletId: wallet1.id,
                toWalletId: wallet2.id,
                amount: 100,
            });

            const result = service.getWallet(wallet1.id);

            expect(result.transactions).toHaveLength(3);
            expect(result.wallet.balance).toBe(150);
        });
    });

    describe('getAllWallets', () => {
        it('should return all wallets', () => {
            service.createWallet({ currency: 'USD' });
            service.createWallet({ currency: 'USD' });

            const wallets = service.getAllWallets();

            expect(wallets).toHaveLength(2);
        });

        it('should return empty array when no wallets exist', () => {
            const wallets = service.getAllWallets();

            expect(wallets).toHaveLength(0);
        });
    });
});
