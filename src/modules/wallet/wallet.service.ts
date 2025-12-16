import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { Wallet } from '../../models/wallet.model';
import {
    Transaction,
    TransactionType,
} from '../../models/transaction.model';
import {
    WalletNotFoundException,
    InsufficientBalanceException,
    DuplicateTransactionException,
    SameWalletTransferException,
} from '../../commons/exceptions/wallet.exceptions';
import { CreateWalletDto } from '../../commons/dto/create-wallet.dto';
import { FundWalletDto } from '../../commons/dto/fund-wallet.dto';
import { TransferDto } from '../../commons/dto/transfer.dto';

@Injectable()
export class WalletService {
    private wallets: Map<string, Wallet> = new Map();
    private transactions: Map<string, Transaction> = new Map();
    private idempotencyKeys: Map<string, string> = new Map(); 

    createWallet(createWalletDto: CreateWalletDto): Wallet {
        const walletId = uuidv4();
        const wallet = new Wallet(walletId, createWalletDto.currency || 'USD');
        this.wallets.set(walletId, wallet);
        return wallet;
    }

    fundWallet(walletId: string, fundWalletDto: FundWalletDto): Wallet {
        const wallet = this.wallets.get(walletId);
        if (!wallet) {
            throw new WalletNotFoundException(walletId);
        }

        if (fundWalletDto.idempotencyKey) {
            const existingTransactionId = this.idempotencyKeys.get(
                fundWalletDto.idempotencyKey,
            );
            if (existingTransactionId) {
                throw new DuplicateTransactionException(fundWalletDto.idempotencyKey);
            }
        }

        wallet.balance += fundWalletDto.amount;
        wallet.updatedAt = new Date();

        const transactionId = uuidv4();
        const transaction = new Transaction(
            transactionId,
            walletId,
            TransactionType.FUND,
            fundWalletDto.amount,
            undefined,
            fundWalletDto.idempotencyKey,
        );
        this.transactions.set(transactionId, transaction);

        if (fundWalletDto.idempotencyKey) {
            this.idempotencyKeys.set(fundWalletDto.idempotencyKey, transactionId);
        }

        return wallet;
    }

    transfer(transferDto: TransferDto): { fromWallet: Wallet; toWallet: Wallet } {
        const { fromWalletId, toWalletId, amount, idempotencyKey } = transferDto;

        if (fromWalletId === toWalletId) {
            throw new SameWalletTransferException();
        }

        if (idempotencyKey) {
            const existingTransactionId = this.idempotencyKeys.get(idempotencyKey);
            if (existingTransactionId) {
                throw new DuplicateTransactionException(idempotencyKey);
            }
        }

        const fromWallet = this.wallets.get(fromWalletId);
        if (!fromWallet) {
            throw new WalletNotFoundException(fromWalletId);
        }

        const toWallet = this.wallets.get(toWalletId);
        if (!toWallet) {
            throw new WalletNotFoundException(toWalletId);
        }

        if (fromWallet.balance < amount) {
            throw new InsufficientBalanceException(
                fromWalletId,
                amount,
                fromWallet.balance,
            );
        }

        fromWallet.balance -= amount;
        fromWallet.updatedAt = new Date();

        toWallet.balance += amount;
        toWallet.updatedAt = new Date();

        const transferOutId = uuidv4();
        const transferInId = uuidv4();

        const transferOutTransaction = new Transaction(
            transferOutId,
            fromWalletId,
            TransactionType.TRANSFER_OUT,
            amount,
            toWalletId,
            idempotencyKey,
        );

        const transferInTransaction = new Transaction(
            transferInId,
            toWalletId,
            TransactionType.TRANSFER_IN,
            amount,
            fromWalletId,
            idempotencyKey,
        );

        this.transactions.set(transferOutId, transferOutTransaction);
        this.transactions.set(transferInId, transferInTransaction);

        if (idempotencyKey) {
            this.idempotencyKeys.set(idempotencyKey, transferOutId);
        }

        return { fromWallet, toWallet };
    }

    getWallet(walletId: string): { wallet: Wallet; transactions: Transaction[] } {
        const wallet = this.wallets.get(walletId);
        if (!wallet) {
            throw new WalletNotFoundException(walletId);
        }

        const walletTransactions = Array.from(this.transactions.values()).filter(
            (transaction) => transaction.walletId === walletId,
        );

        return {
            wallet,
            transactions: walletTransactions,
        };
    }

    getAllWallets(): Wallet[] {
        return Array.from(this.wallets.values());
    }
}
